/*
 *
 * Copyright Marc Ketel
 * SPDX-License-Identifier: Apache-2.0
 *
 */

#pragma once

#include <ConfigStore.h>

/*
 * The settings that DevicePortal shares with the firmware, in NVS.
 *
 * The password hash of the store holds the plain access point password,
 * because the touchscreen shows it. It also unlocks the page.
 */
namespace web_config {
    constexpr const char *NVS_NAMESPACE = "iot12";

    // Load the settings, and create the access point password on the first boot.
    void setup(void);

    // Hostname, WiFi networks, time settings and access point password.
    config::ConfigStore &store(void);
}
