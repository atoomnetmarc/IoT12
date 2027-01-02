/*
 *
 * Copyright Marc Ketel
 * SPDX-License-Identifier: Apache-2.0
 *
 */

#include "WebConfigStore.h"

#include <ConfigStore.h>
#include <esp32/PreferencesStorage.h>
#include <esp_random.h>

#include "DeviceName.h"
#include "Log.h"

static const char *tag = "Config";

namespace {
    config::esp32::PreferencesStorage storage(web_config::NVS_NAMESPACE);
    config::ConfigStore configStore(storage);

    // Store a new password: 8 lowercase letters and 4 digits.
    void createPassword(void) {
        char password[13] = {0};

        for (size_t i = 0; i < 8; i++) {
            password[i] = static_cast<char>('a' + esp_random() % 26);
        }
        for (size_t i = 8; i < 12; i++) {
            password[i] = static_cast<char>('0' + esp_random() % 10);
        }

        if (!configStore.setPasswordHash(password)) {
            LOG_E(tag, "AP password not stored");
        }
    }
}

namespace web_config {
    void setup(void) {
        if (!storage.begin()) {
            LOG_E(tag, "NVS not available");
        }
        configStore.setDefaultHostname(DeviceNameGet());
        configStore.begin();

        if (!configStore.passwordConfigured()) {
            createPassword();
        }
    }

    config::ConfigStore &store(void) {
        return configStore;
    }
}
