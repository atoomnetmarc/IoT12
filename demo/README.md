# IoT12 browser demo

This demo runs the firmware of the main processor on an emulated ESP32 in the browser. The page shows a workbench in three.js. The visitor installs nothing.

The heat controller, the soldering iron and the coffee are a simulation. No real tip gets hot.

| Object | What the visitor can do |
| ------ | ----------------------- |
| IoT12 | Touch the screen, use the power switch, unplug the handle |
| Soldering iron | Drag it to a pad, the wet sponge or the coffee. It stays in the coffee when you let go |
| Practice board | Solder both ends of each resistor and connect the 9V battery. The LED of each good resistor goes on. Too much heat loosens a pad |
| Thermometer | Drag the probe to the coffee, the tip or a pad. It stays in the coffee or on the tip |
| Laptop | Use the web page of the firmware, type on the keyboard, push the power button |
| Console | Send commands to the firmware. `audio unmute` and `audio tone 880 500` play a tone of the firmware |
| Sound | Turn the sounds off or on. The browser starts them after the first click |

# Build and run

You need PlatformIO, Python 3 and curl.

```
./build.sh
python3 -m http.server -d dist
```

Open <http://localhost:8000>. The folder `dist` is a static site. The laptop needs a service worker, so use HTTPS or localhost.

Run `./assemble.sh` after a change in `www`.

# How it works

| File | Purpose |
| ---- | ------- |
| `build.sh` | Builds the firmware, downloads the emulator and three.js, and calls `assemble.sh` |
| `assemble.sh` | Puts the site in `dist` |
| `nvs.csv` | Settings in the firmware image: the emulated WiFi network |
| `model/build.sh` | Makes `www/assets/iot12.glb` from the FreeCAD assembly |
| `www/main.js` | Connects the page, the workbench and the emulator |
| `www/emulator-worker.js` | Runs the emulator and the virtual board in a web worker |
| `www/hardware/` | Virtual board: display, touch controller, heat controller, speaker data and coffee |
| `www/storage.js` | Keeps the demo in the browser |
| `www/scene/` | The 3D scene |
| `www/laptop/sw.js`, `www/laptop-browser.js`, `www/web-bridge.js` | Lead the web requests of the laptop to the web server of the firmware |

The emulator is [esp-emu](https://github.com/espressif/esp-emulator) by Espressif (Apache-2.0). The scene uses [three.js](https://threejs.org) (MIT).

The PlatformIO environment `demo` defines `BROWSER_DEMO`. It adapts the firmware to the emulator: an active WiFi scan, idle time in the main loop, the length of a touch read and short transfers for a screenshot.

The browser keeps the settings partition (NVS) of the firmware in `localStorage`, so settings survive a page reload. It also keeps the state of the workbench: the temperatures, the heater, the coffee, the practice board, the tools and the view. The button "Reset" clears everything, but not the choice of the laptop.

## Laptop

The laptop is a QuBit-V Q5, a RISC-V quantum computer that does not exist. Its power button does not change the firmware. A click on the start screen skips it.

Choose another appearance in the console of the browser: `laptop.style = "clam"`. `laptop.styles` gives the names: `cyberdeck` (default), `thinkpad`, `future`, `clam` and `t14`. The browser keeps the choice, also after "Reset".

| File in `www/scene/` | Purpose |
| -------------------- | ------- |
| `laptop.js` | Screen, power and typing |
| `laptop-styles.js` | The appearances |
| `laptop-boot.js` | The pictures of the start and the stop |
| `keyboard.js` | The layouts and the moving keys |

## Heat

`www/hardware/heat-controller.js` has the I2C registers and the PID calculation of the heat controller firmware. The electrical values come from its `MEASUREMENTS.md`. The heating element and the tip each have a thermal mass. Their heat capacities, and all values of the coffee, are estimates.
