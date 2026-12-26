/*
 *
 * Copyright Marc Ketel
 * SPDX-License-Identifier: Apache-2.0
 *
 */

#pragma once

/*
 * Connects the modules, and sets the order in which they are set up and
 * serviced. main.cpp only calls these two functions.
 */
void AppSetup(void);
void AppLoop(void);
