/*
 *
 * Copyright Marc Ketel
 * SPDX-License-Identifier: Apache-2.0
 *
 */

#include <Arduino.h>

#include "App.h"

void setup() {
    AppSetup();
}

void loop() {
    AppLoop();
#ifdef BROWSER_DEMO
    delay(10); // Idle time lets the emulator run at real speed
#endif
}
