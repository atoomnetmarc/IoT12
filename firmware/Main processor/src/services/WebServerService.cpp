/*
 *
 * Copyright Marc Ketel
 * SPDX-License-Identifier: Apache-2.0
 *
 */

#include "WebServerService.h"

#include <Arduino.h>
#include <DevicePortal.h>
#include <ESPAsyncWebServer.h>
#include <WiFi.h>
#include <esp_system.h>

#include <atomic>
#include <cmath>
#include <cstdarg>
#include <cstring>
#include <memory>
#include <vector>

#include "DeviceName.h"
#include "EventLog.h"
#include "GitCommit.h"
#include "HandleDiagnosis.h"
#include "HeatController.h"
#include "HomeWiFiService.h"
#include "LifetimeStats.h"
#include "Log.h"
#include "SourceBundle.h"
#include "SystemCommands.h"
#include "Temperature.h"
#include "TemperatureUnit.h"
#include "WebConfigStore.h"
#include "WebContent.h"
#include "display.h"

#ifndef PRODUCT_VERSION
#define PRODUCT_VERSION "unknown"
#endif

#ifndef GIT_COMMIT
#define GIT_COMMIT "unknown"
#endif

static const char *tag = "Web";

namespace {
    // Set in the web server task; loop() reconnects the station.
    std::atomic<bool> credentialsChanged{false};

    char apIpValue[16] = {0};
    bool uploadWasRunning = false;
    int lastUploadError = 0;

    portal::PortalConfig portalConfig(void) {
        portal::PortalConfig config;
        config.cookieName = "iot12_session";
        config.apPrefix = DEVICE_NAME_PREFIX;
        // Points into the store, so a new password applies to the next AP start.
        config.apPassword = web_config::store().passwordHash();
        config.appJsonSize = 2048;
        config.appCss = WEBUI_APP_CSS;
        config.appCssLen = WEBUI_APP_CSS_LEN;
        config.appJs = WEBUI_APP_JS;
        config.appJsLen = WEBUI_APP_JS_LEN;
        return config;
    }

    // The portal, built on the first use, after the store has its values.
    portal::DevicePortal &devicePortal(void) {
        static portal::DevicePortal instance(web_config::store(), portalConfig());
        return instance;
    }

    // Append formatted text to the state message and advance the cursor.
    void appendJson(char *&cursor, size_t &left, const char *format, ...) {
        va_list args;
        va_start(args, format);
        int written = vsnprintf(cursor, left, format, args);
        va_end(args);

        if (written > 0 && static_cast<size_t>(written) < left) {
            cursor += written;
            left -= written;
        }
    }

    // Append a float as a JSON number, or null when it is not finite.
    void appendJsonFloat(char *&cursor, size_t &left, float value, int digits) {
        if (isfinite(value)) {
            appendJson(cursor, left, "%.*f", digits, value);
        } else {
            appendJson(cursor, left, "null");
        }
    }

    // Append a key and a float value to the state message.
    void appendJsonKeyFloat(char *&cursor, size_t &left, const char *key, float value, int digits) {
        appendJson(cursor, left, ",\"%s\":", key);
        appendJsonFloat(cursor, left, value, digits);
    }

    // Append a key and a text value to the state message.
    void appendJsonKeyText(char *&cursor, size_t &left, const char *key, const char *value) {
        appendJson(cursor, left, ",\"%s\":\"%s\"", key, value);
    }

    // Converts a Kelvin value to the active display unit.
    float displayTemperature(float kelvin) {
        return temperature_unit::active()->fromKelvin(kelvin);
    }

    // Writes the live values for the status and the state stream of DevicePortal.
    void writeStatus(char *out, size_t outSize) {
        bool heater = HeatController.getHeaterState() == HEATER_STATE::ON;
        HandleDiagnosis diagnosis = HandleDiagnosisClassify();

        char *cursor = out;
        size_t left = outSize;

        appendJson(cursor, left, "\"tip\":");
        appendJsonFloat(cursor, left, displayTemperature(HeatController.getTemperatureTip()), 1);
        appendJsonKeyFloat(cursor, left, "set", displayTemperature(HeatController.getTargetTemperature()), 1);
        appendJsonKeyFloat(cursor, left, "ntc", displayTemperature(HeatController.getTemperatureNTC()), 1);
        appendJsonKeyText(cursor, left, "unit", temperature_unit::id());
        appendJsonKeyText(cursor, left, "unitSymbol", temperature_unit::active()->symbol);
        appendJson(cursor, left, ",\"unitDecimals\":%u", static_cast<unsigned>(temperature_unit::active()->decimals));
        appendJsonKeyFloat(cursor, left, "duty", HeatController.getHeaterDuty(), 1);
        appendJsonKeyFloat(cursor, left, "current", HeatController.getIronCurrent(), 2);
        appendJsonKeyText(cursor, left, "handle", HandleStateName(diagnosis.state));
        appendJsonKeyFloat(cursor, left, "ntc_v", HeatController.getVoltageNTC(), 3);
        appendJsonKeyFloat(cursor, left, "tc_mv", HeatController.getVoltageThermocouple() * 1000.0f, 1);
        appendJsonKeyFloat(cursor, left, "vin_off", HeatController.getSupplyVoltage(), 2);
        appendJsonKeyFloat(cursor, left, "vin_on", HeatController.getVoltageVinOn(), 2);
        appendJsonKeyFloat(cursor, left, "iron_off", HeatController.getCurrentIronOff(), 3);
        appendJsonKeyFloat(cursor, left, "iron_on", HeatController.getCurrentIronOn(), 3);
        appendJsonKeyFloat(cursor, left, "rtip", HeatController.getResistanceTip(), 2);
        appendJsonKeyFloat(cursor, left, "rsupply", HeatController.getResistanceSupply(), 2);
        appendJson(cursor, left, ",\"heater\":%s", heater ? "true" : "false");
        appendJson(cursor, left, ",\"linked\":%s", HeatController.linkUp() ? "true" : "false");
        appendJsonKeyText(cursor, left, "wifi", home_wifi::stateName(home_wifi::getState()));

        appendJson(cursor, left, ",\"total\":%lu", static_cast<unsigned long>(lifetime_stats::totalSeconds()));
        appendJson(cursor, left, ",\"boots\":%lu", static_cast<unsigned long>(lifetime_stats::bootCount()));
        appendJsonKeyText(cursor, left, "reset", system_commands::resetReasonName(esp_reset_reason()));
        appendJson(cursor, left, ",\"heap_max\":%u", static_cast<unsigned int>(ESP.getMaxAllocHeap()));
        appendJson(cursor, left, ",\"heap_size\":%u", static_cast<unsigned int>(ESP.getHeapSize()));
        appendJsonKeyFloat(cursor, left, "die", displayTemperature(temperatureRead() + 273.15f), 1);

        appendJson(cursor, left, ",\"minionUptime\":%lu", static_cast<unsigned long>(HeatController.getUptime()));
        appendJsonKeyText(cursor, left, "minionReset", HeatController.getResetCauseName());
        appendJson(cursor, left, ",\"minionFreeRam\":%lu", static_cast<unsigned long>(HeatController.getFreeRam()));
        appendJson(cursor, left, ",\"minionEvents\":%u", static_cast<unsigned int>(HeatController.getEventCount()));
        appendJsonKeyFloat(cursor, left, "minionDie", displayTemperature(HeatController.getDieTemperature() + 273.15f), 1);
        appendJsonKeyFloat(cursor, left, "minionVdd", HeatController.getVdd(), 2);

        appendJson(cursor, left, ",\"linkAge\":%lu", static_cast<unsigned long>(HeatController.linkAgeMs()));
        appendJson(cursor, left, ",\"heartbeats\":%lu", static_cast<unsigned long>(HeatController.heartbeatCount()));
        appendJson(cursor, left, ",\"errors\":%lu", static_cast<unsigned long>(HeatController.errorCount()));
        appendJson(cursor, left, ",\"rewrites\":%lu", static_cast<unsigned long>(HeatController.rewriteCount()));
        appendJson(cursor, left, ",\"forcedOff\":%lu", static_cast<unsigned long>(HeatController.getForcedOffCount()));
        appendJson(cursor, left, ",\"lastInt\":%lu", static_cast<unsigned long>(HeatController.getLastInterrupt()));
        appendJson(cursor, left, ",\"compatible\":%s", HeatController.isCompatible() ? "true" : "false");

        appendJson(cursor, left, ",\"cycles\":%lu", static_cast<unsigned long>(HeatController.getCycleCount()));
        appendJson(cursor, left, ",\"adcMs\":%lu", static_cast<unsigned long>(HeatController.getAdcReadMs()));

        float p, i, d, heatfactor;
        HeatController.getPidTerms(&p, &i, &d, &heatfactor);
        appendJsonKeyFloat(cursor, left, "p", p, 4);
        appendJsonKeyFloat(cursor, left, "i", i, 4);
        appendJsonKeyFloat(cursor, left, "d", d, 4);
        appendJsonKeyFloat(cursor, left, "heatfactor", heatfactor, 4);

        float kp, ki, kd;
        HeatController.getPidGains(&kp, &ki, &kd);
        appendJsonKeyFloat(cursor, left, "kp", kp, 5);
        appendJsonKeyFloat(cursor, left, "ki", ki, 5);
        appendJsonKeyFloat(cursor, left, "kd", kd, 6);

        uint32_t pwmDuty, pwmPeriod;
        HeatController.getPwmRaw(&pwmDuty, &pwmPeriod);
        appendJson(cursor, left, ",\"pwmDuty\":%lu", static_cast<unsigned long>(pwmDuty));
        appendJson(cursor, left, ",\"pwmPeriod\":%lu", static_cast<unsigned long>(pwmPeriod));

        appendJsonKeyFloat(cursor, left, "shakeV", HeatController.getShakeVoltage(), 3);

        uint8_t shakePhase;
        bool shakeRaw, shakeDebounced, shakeExpired;
        HeatController.getShakeState(&shakePhase, &shakeRaw, &shakeDebounced, &shakeExpired);
        appendJson(cursor, left, ",\"shakePhase\":%u", static_cast<unsigned int>(shakePhase));
        appendJson(cursor, left, ",\"shakeRaw\":%s", shakeRaw ? "true" : "false");
        appendJson(cursor, left, ",\"shakeDebounced\":%s", shakeDebounced ? "true" : "false");
        appendJson(cursor, left, ",\"shakeExpired\":%s", shakeExpired ? "true" : "false");
        appendJson(cursor, left, ",\"shakeAge\":%lu", static_cast<unsigned long>(HeatController.getShakeLastMotionAge()));
    }

    // Writes the fixed device data that the page fetches after a reboot.
    void writeDeviceInfo(char *out, size_t size) {
        char *cursor = out;
        size_t left = size;

        appendJson(cursor, left, "\"git\":\"%s\",\"build\":\"%s\",", GIT_COMMIT, __DATE__ " " __TIME__);
        appendJson(cursor, left, "\"unitSymbol\":\"%s\",\"unitDecimals\":%u,",
                   temperature_unit::active()->symbol, static_cast<unsigned>(temperature_unit::active()->decimals));
        appendJson(cursor, left, "\"board\":\"esp32dev\",\"chip\":\"%s\",\"chipRevision\":%u,",
                   ESP.getChipModel(), static_cast<unsigned>(ESP.getChipRevision()));
        appendJson(cursor, left, "\"cores\":%u,\"cpuMhz\":%u,\"sdk\":\"%s\",",
                   static_cast<unsigned>(ESP.getChipCores()), static_cast<unsigned>(ESP.getCpuFreqMHz()), ESP.getSdkVersion());
        appendJson(cursor, left, "\"flashSize\":%u,\"flashSpeed\":%u,\"flashMode\":%u,",
                   static_cast<unsigned>(ESP.getFlashChipSize()), static_cast<unsigned>(ESP.getFlashChipSpeed()),
                   static_cast<unsigned>(ESP.getFlashChipMode()));
        uint32_t sketchSize = ESP.getSketchSize();
        uint32_t freeSketch = ESP.getFreeSketchSpace() > sketchSize ? ESP.getFreeSketchSpace() - sketchSize : 0;
        appendJson(cursor, left, "\"sketchSize\":%u,\"freeSketch\":%u,",
                   static_cast<unsigned>(sketchSize), static_cast<unsigned>(freeSketch));
        appendJson(cursor, left, "\"mac\":\"%s\",", WiFi.macAddress().c_str());

        appendJson(cursor, left, "\"minion\":{\"linked\":%s,\"compatible\":%s,",
                   HeatController.linkUp() ? "true" : "false",
                   HeatController.isCompatible() ? "true" : "false");
        appendJson(cursor, left, "\"version\":\"%s\",\"board\":\"%s\",\"build\":\"%s\",",
                   HeatController.getFirmwareVersion(), HeatController.getBoard(), HeatController.getBuild());
        appendJson(cursor, left, "\"sketchSize\":%u,\"freeSketch\":%u,",
                   static_cast<unsigned>(HeatController.getSketchSize()),
                   static_cast<unsigned>(HeatController.getFreeSketch()));

        SerialNumber_t sn = HeatController.getSerialNumber();
        appendJson(cursor, left, "\"serial\":\"%08lx%08lx%08lx%08lx\",",
                   static_cast<unsigned long>(sn.word0), static_cast<unsigned long>(sn.word1),
                   static_cast<unsigned long>(sn.word2), static_cast<unsigned long>(sn.word3));

        appendJson(cursor, left, "\"const1\":%u,\"const2\":%.6f,",
                   static_cast<unsigned>(HeatController.getConst1()), HeatController.getConst2());
        appendJson(cursor, left, "\"linkTimeout\":%lu,",
                   static_cast<unsigned long>(HeatController.getLinkTimeout()));
        appendJson(cursor, left, "\"ntcPullup\":%.2f,\"heaterShunt\":%.4f,",
                   HeatController.getResistanceNtcPullup(), HeatController.getResistanceHeaterShunt());
        appendJson(cursor, left, "\"gainDivider\":%.5f,\"gainTemp\":%.2f,\"gainCurrent\":%.2f,",
                   HeatController.getGainVSupplyResistorDivider(),
                   HeatController.getGainHeaterTemperatureAmplifier(),
                   HeatController.getGainHeaterCurrentAmplifier());
        appendJson(cursor, left, "\"thermocoupleOffset\":%.6f,",
                   HeatController.getThermocoupleOffset());
        appendJson(cursor, left, "\"standby1\":%.2f,\"standby2\":%.2f,",
                   displayTemperature(HeatController.getStandbyTemp1()), displayTemperature(HeatController.getStandbyTemp2()));
        appendJson(cursor, left, "\"shakeStage1\":%.0f,\"shakeStage2\":%.0f,\"shakeOff\":%.0f",
                   HeatController.getShakeStage1Ms(), HeatController.getShakeStage2Ms(),
                   HeatController.getShakeOffMs());
        appendJson(cursor, left, "}");
    }

    // Serve the gzipped source archive as a download.
    void handleSource(AsyncWebServerRequest *request) {
        char disposition[96];
        snprintf(disposition, sizeof(disposition), "attachment; filename=\"iot12-source-%s-%s.tar.gz\"", PRODUCT_VERSION, GIT_COMMIT);

        AsyncWebServerResponse *response = request->beginResponse(200, "application/gzip", SOURCE_GZ, SOURCE_GZ_LEN);
        response->addHeader("Content-Disposition", disposition);
        response->addHeader("Cache-Control", "no-cache");
        request->send(response);
    }

    // List the temperature units and the id of the active one.
    void handleUnitGet(AsyncWebServerRequest *request) {
        String json = "{\"active\":\"";
        json += temperature_unit::id();
        json += "\",\"units\":[";

        for (size_t i = 0; i < temperature::unitCount(); i++) {
            const temperature::Unit *unit = &temperature::units()[i];
            if (i > 0) {
                json += ",";
            }
            json += "{\"id\":\"";
            json += unit->id;
            json += "\",\"name\":\"";
            json += unit->name;
            json += "\",\"symbol\":\"";
            json += unit->symbol;
            json += "\",\"common\":";
            json += unit->common ? "true" : "false";
            json += "}";
        }

        json += "]}";
        request->send(200, "application/json", json);
    }

    // Store the temperature unit id of the form field "unit".
    void handleUnitPost(AsyncWebServerRequest *request) {
        if (!request->hasParam("unit", true) || !temperature_unit::set(request->getParam("unit", true)->value().c_str())) {
            request->send(400, "application/json", "{\"ok\":false,\"error\":\"unknown unit\"}");
            return;
        }

        DisplayRequestDraw();
        request->send(200, "application/json", "{\"ok\":true}");
    }

    // Release the panel when the response is destroyed, also on a client
    // disconnect before the last strip was sent.
    struct ScreenshotLock {
        ~ScreenshotLock() {
            DisplayScreenshotEnd();
        }
    };

    // Stream the panel as raw RGB565, one strip at a time. The client turns it
    // into a PNG, so the device never needs a full framebuffer.
    void handleScreenshot(AsyncWebServerRequest *request) {
        constexpr uint16_t STRIP_H = 16;
        const uint16_t width = DisplayWidth();
        const uint16_t height = DisplayHeight();

        if (width == 0 || height == 0) {
            request->send(503, "text/plain", "Display not ready");
            return;
        }

        if (!DisplayScreenshotBegin(3000)) {
            request->send(503, "text/plain", "Display busy");
            return;
        }

        auto buffer = std::make_shared<std::vector<uint16_t>>(static_cast<size_t>(width) * STRIP_H);
        if (!buffer || buffer->empty()) {
            DisplayScreenshotEnd();
            request->send(500, "text/plain", "Out of memory");
            return;
        }

        auto lock = std::make_shared<ScreenshotLock>();

        AsyncWebServerResponse *response = request->beginChunkedResponse(
            "application/octet-stream",
            [buffer, lock, width, height, stripIndex = uint16_t{0}, byteOff = size_t{0}, stripBytes = size_t{0}](uint8_t *chunk, size_t maxLen, size_t filled) mutable -> size_t {
                (void)filled;
                (void)lock;

                if (stripIndex >= (height + STRIP_H - 1) / STRIP_H) {
                    return 0;
                }

                if (byteOff == 0) {
                    uint16_t y = stripIndex * STRIP_H;
                    uint16_t h = (y + STRIP_H <= height) ? STRIP_H : static_cast<uint16_t>(height - y);
                    DisplayScreenshotRead(y, h, buffer->data());
                    stripBytes = static_cast<size_t>(width) * h * 2;
                }

                size_t remain = stripBytes - byteOff;
                size_t copy = (maxLen < remain) ? maxLen : remain;
                memcpy(chunk, reinterpret_cast<const uint8_t *>(buffer->data()) + byteOff, copy);
                byteOff += copy;

                if (byteOff >= stripBytes) {
                    byteOff = 0;
                    stripIndex++;
                }

                return copy;
            });

        response->addHeader("X-Screenshot-Width", String(width));
        response->addHeader("X-Screenshot-Height", String(height));
        response->addHeader("X-Screenshot-Format", "RGB565");
        response->addHeader("Cache-Control", "no-cache");
        request->send(response);
    }

    // Register the routes that DevicePortal does not have.
    void registerRoutes(AsyncWebServer &server) {
        server.on("/api/source", HTTP_GET, handleSource);
        server.on("/api/screenshot", HTTP_GET, handleScreenshot);
        server.on("/api/unit", HTTP_GET, handleUnitGet);
        server.on("/api/unit", HTTP_POST, handleUnitPost);
    }

    // Record the start, the end and the errors of a firmware upload in the event log.
    void logUpload(void) {
        bool running = devicePortal().uploadRunning();
        int error = devicePortal().uploadError();

        if (running && !uploadWasRunning) {
            eventlog::Log.record(eventlog::OTA_START, 0);
        }
        if (error != 0 && error != lastUploadError) {
            eventlog::Log.record(eventlog::OTA_ERROR, error);
        } else if (error == 0 && !running && uploadWasRunning) {
            eventlog::Log.record(eventlog::OTA_END, 0);
        }

        uploadWasRunning = running;
        lastUploadError = error;
    }
}

namespace web_server {
    void setup(void) {
        portal::DevicePortal &portal = devicePortal();

        portal.setStatusProvider(writeStatus);
        portal.setDeviceInfoProvider(writeDeviceInfo);
        portal.setExtraRouteRegistrar(registerRoutes);
        portal.setApStateCallback(home_wifi::setApActive);
        portal.setCredentialsChangedCallback([]() { credentialsChanged = true; });
        portal.setPasswordVerifier([](const char *password, const char *stored) { return strcmp(password, stored) == 0; });
        // The open access point keeps its password until it stops, so the password changes only while it is closed.
        portal.setPasswordWriter([](const char *password) { return !portalActive() && web_config::store().setPasswordHash(password); });
        portal.begin();

        LOG_I(tag, "server started, AP SSID %s", apSsid());
    }

    void loop(void) {
        if (credentialsChanged.exchange(false)) {
            home_wifi::request();
        }

        devicePortal().loop();
        logUpload();
    }

    bool startPortal(void) {
        if (!devicePortal().startConfigAp()) {
            LOG_E(tag, "softAP failed");
            return false;
        }

        snprintf(apIpValue, sizeof(apIpValue), "%s", WiFi.softAPIP().toString().c_str());
        LOG_I(tag, "portal %s at %s", apSsid(), apIpValue);
        return true;
    }

    void stopPortal(void) {
        devicePortal().stopConfigAp();
        LOG_I(tag, "portal stopped");
    }

    bool portalActive(void) {
        return devicePortal().isApActive();
    }

    bool running(void) {
        return devicePortal().isRunning();
    }

    const char *apSsid(void) {
        return DeviceNameGet();
    }

    const char *apPassword(void) {
        return web_config::store().passwordHash();
    }

    const char *apIp(void) {
        return portalActive() ? apIpValue : "";
    }

    bool otaActive(void) {
        return devicePortal().uploadRunning();
    }

    uint8_t otaProgress(void) {
        return devicePortal().uploadProgress();
    }

    int otaError(void) {
        return devicePortal().uploadError();
    }
}
