# Main processor

The main processor is the ESP32 controller of the soldering iron. It drives the touchscreen, the audio output and the network services, and it controls the heat controller over the I2C minion bus.

## Hardware

- ESP32 (esp32dev) with 16 MB flash.
- ILI9341 320x240 display with an XPT2046 touch controller, rotation 1.
- MAX98357A I2S audio amplifier.
- Heat controller on I2C address 0x2A, HEAT_INT on GPIO35.

## Heat link

The main processor is the I2C master. It reads register 0x11 once per second as the link heartbeat. The heat controller forces the heater off when the heartbeat stops for 5 seconds. The register map matches the heat controller README. The main processor refuses register writes when the firmware version differs.

## Handle diagnosis

The main processor classifies the handle from the measurements that the heat controller publishes. The first match wins.

| Order | State | Condition | Line 1 | Line 2 |
| ----- | ----- | --------- | ------ | ------ |
| 1 | `LOSS` | `linkUp()` is false | `HW fault` | `Heat ctrl absent` |
| 2 | `NO_HANDLE` | `NTC_V > 2.5` | `No handle` | `Connect T12 handle` |
| 3 | `SUPPLY_OFF` | `VIN_OFF_V < 5` | `24V is off` | `Switch 24V on` |
| 4 | `NO_TIP` | `THERMOCOUPLE_MV / 1000 * gain > 1.5`, or heater on for 1 s AND `duty > 0.2` AND `IRON_CURRENT_ON_A < 0.1` | `No T12 tip` | `Press tip in firmly` |
| 5 | `OK` | none of the above | tip temperature | `SET`/`PWM` |

The thresholds come from the measurement log in the heat controller `MEASUREMENTS.md`. The thermocouple check works with the heater off. The current check waits 1 s after the heater turns on, because the heat controller refreshes `IRON_CURRENT_ON_A` one cycle later. The `sensor` command prints `HANDLE_STATE`.

## Display

The carousel has four screens:

| Screen  | Content                                                                                              |
| ------- | ---------------------------------------------------------------------------------------------------- |
| Home    | Tip temperature, setpoint, PWM duty, heater state, power and setpoint buttons, AP button. |
| Network | WiFi state, SSID, IP address, RSSI, AP button                                                        |
| Info    | Firmware version, session uptime, lifetime total, boot count                                         |
| Touch   | Touch calibration and touch test buttons                                                             |

When the handle has a fault, the Home screen shows two lines instead of the tip temperature and the status: the fault and the action to take. The action line is green, or red in the `LOSS` state. A fault appears after it is stable for one second. The `SUPPLY_OFF` fault appears only after you press POWER.

The POWER button can always stop the heater. It can start the heater only in the `OK` state. Its color shows the state:

- Green: the heater is on.
- Yellow: the heater is on and the target is lowered for standby.
- Red: the 24V supply is off (`SUPPLY_OFF`).

Each press changes the setpoint by the equivalent of 5 C in the active unit. When you hold the button, the change repeats after 500 ms and then every 150 ms. The setpoint range is 0-450 C.

The `display info` command prints the panel, bus, touch and backlight configuration, including the controller IDs read over SPI.

## Audio

The MAX98357A plays tones at 16 kHz through I2S. The gain is 6, 9, 12 or 15 dB.

## Network

The device connects to one of two configured WiFi networks. When no network is available it starts an access point with a captive portal. The hostname and mDNS name are `iot12-xxxxxx`, where `xxxxxx` is the last three bytes of the station MAC address.

The web server serves the page and these routes:

| Route           | Method | Content                                                          |
| --------------- | ------ | ---------------------------------------------------------------- |
| `/api/status`   | GET    | WiFi state, IP, RSSI, portal state, uptime, heap                 |
| `/api/device`   | GET    | Fixed ESP32 and heat controller data, fetched after a reboot     |
| `/api/config`   | GET    | Configured network SSIDs, the active temperature unit and the unit list |
| `/api/screenshot` | GET  | RGB565 screenshot of the display                                 |
| `/api/session`  | GET    | Whether the request carries a valid session cookie               |
| `/api/login`    | POST   | Check the AP password and set the session cookie                 |
| `/api/logout`   | POST   | Clear the session cookie in the browser                          |
| `/api/regenerate` | POST | Replace the AP password and rotate the session token             |
| `/api/wifi`     | POST   | Save the network list and reconnect; requires unlock in station mode |
| `/api/unit`     | POST   | Store the temperature unit id; no unlock required                |
| `/api/ota`      | POST   | Upload a firmware image; requires unlock in station mode         |
| `/api/source`   | GET    | Gzipped tar of the main processor and heat controller source     |
| `/api/stream`   | GET    | Server-sent events with the live state                           |

In portal mode the write routes are open, because the client needs the AP password to join the access point. In station mode the user unlocks the page with the AP password, and the browser receives an HttpOnly session cookie. The cookie is valid until the device reboots. Logout clears the cookie in that browser. A new AP password also creates a new session token, which locks out every other browser.

The live state contains:

- Heater: tip, setpoint, NTC, duty, iron current, heater state, PID terms and gains, raw PWM values
- Handle: handle state, the eight handle measurements, shake state
- Network: WiFi state, SSID, IP, RSSI, portal state
- ESP32: uptime, total uptime, boot count, reset reason, heap, die temperature
- Heat controller: uptime, reset cause, die temperature, supply, link state, link counters
- Unit: id, symbol and decimals of the active unit. Every temperature is in this unit.

The page shows the data in cards:

| Card       | Content                                                              |
| ---------- | -------------------------------------------------------------------- |
| Live       | Handle state, the action to take and the measurements                |
| Device     | Name, board, chip, uptime and heap                                   |
| Firmware   | Version, git commit and build time                                   |
| Network    | Network data                                                         |
| Nerd stats | Fixed ESP32 and heat controller data, and the live counters          |

## Source download

The build packs the main processor and heat controller source trees into one gzipped tar archive and embeds it in the firmware. The Source card links to the GitHub repository and downloads the archive from `/api/source`. The archive holds the source files as they are at build time, including changes that are not committed. The file name carries the product version and the git commit.

## Nerd stats

The Nerd stats card shows every counter and identity field that the two processors expose. The page fetches the fixed data from `/api/device` once. It fetches the data again when the ESP32 or the heat controller reboots, which it detects when an uptime goes backwards. The live counters arrive in the state stream.

The heat controller registers that feed the card are listed in the heat controller README. The ESP32 side uses the Arduino-ESP32 `ESP` API, `temperatureRead()` for the die temperature and the lifetime counters from NVS.

## Temperature units

The web UI and the touch display show every temperature in the unit stored in NVS. The default is Celsius. The unit list comes from the shared `Temperature` library in `firmware/lib/Temperature`. The first three entries are the common units. The other units follow below a divider. The ESP32 converts the values before it sends the state, so the browser only formats them. The heat controller uses Kelvin internally.

To change the unit, use the web page or `unit set <id>` in the serial CLI. You do not have to unlock the page.

## Storage

The main processor stores these values in NVS:

- lifetime counters
- touch calibration
- network list
- access point password, which also unlocks the web UI in station mode
- temperature unit id

## Serial CLI

The serial port runs at 115200 baud. The CLI provides system, log, heat, link, sensor, net, display, ui, unit, audio, screen and stats commands. Use `help` for the command list. The `sensor` command prints the handle measurements and the `HANDLE_STATE`, or `LINK: LOSS` when the link is down. The `unit` command prints the active unit, `unit list` prints every id and `unit set <id>` stores a new one.

## Build

```
pio run
```

The build generates `include/WebContent.h` from the `webui` directory, generates `include/SourceBundle.h` from the two source trees, and generates `include/GitCommit.h` with the short git commit.
