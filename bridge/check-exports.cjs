// Map images without executing DllMain or loading dependencies. Never call the returned pointers.
const k = require('./ffi/node_modules/koffi')
const path = require('node:path')
const kernel = k.load('kernel32.dll')
const map = kernel.func('void * __stdcall LoadLibraryExW(str16, void *, uint32_t)')
const find = kernel.func('void * __stdcall GetProcAddress(void *, str)')
const release = kernel.func('int __stdcall FreeLibrary(void *)')
if (process.arch !== 'ia32') throw Error('Use 32-bit Node')
const root = path.join(process.env['ProgramFiles(x86)'], 'GrgBanking', 'GRGDevDriver')
for (const [dll, names] of Object.entries({
  BarcodeScannerDev: ['hOpenLogicDevice','iGetStatus','iScan','vCloseLogicDevice'],
  RFIDCDev: ['hOpenLogicDevice','iGetDevStatus','vCloseLogicDevice'],
  SysPrinterDev: ['iCreateInstance','iEnumPrinter','iGetPrinterStatus','vDestroyInstance'],
  IOSignalCtrBoardDev: ['hOpenLogicDevice','iGetDevVersion']
})) {
  const handle = map(path.join(root,dll+'.dll'), null, 1)
  if (!handle) throw Error('Cannot map '+dll)
  try {
    for (const name of names) if (!find(handle,name)) throw Error(dll+' missing '+name)
    console.log(dll, names.join(', '))
  } finally { release(handle) }
}
