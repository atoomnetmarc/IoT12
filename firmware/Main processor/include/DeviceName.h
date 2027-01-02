/*
 *
 * Copyright Marc Ketel
 * SPDX-License-Identifier: Apache-2.0
 *
 */

#pragma once

constexpr const char *DEVICE_NAME_PREFIX = "iot12-";

// Build the device name "iot12-<mac>" from the STA MAC address.
void DeviceNameSetup(void);

// Device name, also used as the AP SSID and the default hostname.
const char *DeviceNameGet(void);
