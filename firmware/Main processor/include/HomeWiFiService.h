/*
 *
 * Copyright Marc Ketel
 * SPDX-License-Identifier: Apache-2.0
 *
 */

#pragma once

#include <stddef.h>
#include <stdint.h>

/*
 * Station connection state machine.
 *
 * The service scans for the configured networks, connects to the strongest
 * match, and reconnects after a drop. A connected station stays connected
 * while the access point is open, but the service starts no new scan then,
 * because a scan disturbs the clients of the access point.
 */
namespace home_wifi {
    enum class State : uint8_t {
        IDLE,
        SCANNING,
        CONNECTING,
        CONNECTED,
    };

    // Start the state machine.
    void setup(void);

    // Advance the state machine; call from the application loop.
    void loop(void);

    // Request a connect attempt with the configured networks.
    void request(void);

    // Current state.
    State getState(void);

    // Name of a state, for the CLI and the page.
    const char *stateName(State state);

    // Tell the service that the access point opens or closes.
    void setApActive(bool active);

    // Connect and disconnect counters.
    uint32_t connectCount(void);
    uint32_t disconnectCount(void);
}
