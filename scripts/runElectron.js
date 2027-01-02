// Starts Electron for development (npm start).
// On Linux it adds --ozone-platform=x11: Electron 38+ defaults to Wayland, and Wayland
// cannot place the output window on a monitor (see src/electron/utils/commandLineSwitches.ts).
// The installed app gets the same flag from electron-builder.yaml. Windows needs nothing.
const { spawn } = require("child_process")
const electron = require("electron")

const args = process.platform === "linux" ? ["--ozone-platform=x11"] : []
const child = spawn(electron, [".", ...args], { stdio: "inherit" })
child.on("exit", (code, signal) => process.exit(signal ? 1 : code))
