/*
 *
 * Copyright Marc Ketel
 * SPDX-License-Identifier: Apache-2.0
 *
 */

#pragma once

#include <stdint.h>

/*
 * The DevicePortal web server, with the routes and the live values of IoT12.
 *
 * The server runs in both STA and AP mode. The portal, which is the config
 * access point, is started and stopped only on an explicit action from the
 * touchscreen, the page or the CLI.
 */
namespace web_server {
    // Register the routes and start the server.
    void setup(void);

    // Service DevicePortal, a change of the WiFi networks and the upload log.
    void loop(void);

    // Start the AP portal; a connected station stays connected.
    bool startPortal(void);

    // Stop the AP portal.
    void stopPortal(void);

    // True while the AP portal is open.
    bool portalActive(void);

    // True while the server is running.
    bool running(void);

    // AP identity, for the touchscreen and the CLI.
    const char *apSsid(void);
    const char *apPassword(void);
    const char *apIp(void);

    // Firmware upload state, for the CLI.
    bool otaActive(void);
    uint8_t otaProgress(void);
    int otaError(void);
}
