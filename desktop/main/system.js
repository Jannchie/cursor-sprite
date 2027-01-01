// What the overlay needs of the system it runs on.
export const { WINDOW, SECRET_FIELD, ONE_MONITOR, attach, monitors, pointer, pointerOverFullscreen } = await import(process.platform === 'darwin' ? './darwin.js' : './win32.js')
