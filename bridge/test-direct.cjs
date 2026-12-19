// Diagnostic only. Each driver is initialized in a fresh x86 process.
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const targets = {
  BarcodeScannerDev: 'iGetStatus',
  RFIDCDev: 'iGetDevStatus',
  SysPrinterDev: 'iGetDllVersion',
  IOSignalCtrBoardDev: 'iGetIODevStatus'
}
if (process.arch !== 'ia32') throw Error('Use bridge/package/bin/node.exe')
const name = process.argv[2]
if (!name) {
  for (const dll of Object.keys(targets)) {
    const res = spawnSync(process.execPath,[__filename,dll],{encoding:'utf8',windowsHide:true,timeout:10000})
    console.log(dll, res.stdout.trim(), res.stderr.trim(), res.error?.message || res.status)
    if(res.status !== 0) process.exitCode=1
  }
} else {
  if (!Object.hasOwn(targets,name)) throw Error('Invalid driver')
  const k = require('./ffi/node_modules/koffi')
  const kernel=k.load('kernel32.dll')
  kernel.func('uint32_t __stdcall SetErrorMode(uint32_t)')(0x8003)
  const add=kernel.func('void * __stdcall AddDllDirectory(str16)')
  const root=path.join(process.env['ProgramFiles(x86)'],'GrgBanking')
  const base=path.join(root,'GRGDevDriver')
  for(const dir of [base,'C:\\GrgBanking\\Dunite\\bin'])if(!add(dir))throw Error(dir)
  const load=kernel.func('void * __stdcall LoadLibraryExW(str16, void *, uint32_t)')
  const lookup=kernel.func('void * __stdcall GetProcAddress(void *, str)')
  const moduleHandle=kernel.func('void * __stdcall GetModuleHandleW(str16)')
  const file=path.join(base,name+'.dll')
  const h=load(file,null,0xd00)
  if(!h) throw Error('LoadLibraryExW '+k.errno())
  const ptr=lookup(h,targets[name])
  if(!ptr) throw Error('Missing export')
  console.log('initialized',targets[name], 'MSXFS loaded:',!!moduleHandle('msxfs.dll'))
  if(name==='BarcodeScannerDev'){
    const fn=lookup(h,'iGetVersion')
    const code=Buffer.from(k.view(fn,93))
    if(!code.toString('hex').startsWith('83ec1456e8a7fcffff') ||
       !code.includes(Buffer.from('e8ac4700005e83c414c20400','hex'))) throw Error('Unrecognized driver build')
    const output=Buffer.alloc(65536)
    const rc=k.call(fn,k.proto('int32_t __stdcall ScannerVersion(void *)'),output)
    console.log('iGetVersion',rc, JSON.stringify(output.toString('utf8',0,Math.min(128,output.indexOf(0)))), 'MSXFS loaded:',!!moduleHandle('msxfs.dll'))
  }
  if(name==='SysPrinterDev'){
    // Only test the observed stdcall null guard. No printer handle, no job.
    const prefix=Buffer.from(k.view(ptr,19)).toString('hex')
    if(prefix==='558bec8b4d0885c97509b8a10a00005dc20800'){
      const getVersion=k.proto('int32_t __stdcall GetVersionProbe(void *, void *)')
      const rc=k.call(ptr,getVersion,null,null)
      console.log('version null guard:',rc)
      if(rc!==2721)throw Error('Unexpected response')
    }
  }
  if(!kernel.func('int __stdcall FreeLibrary(void *)')(h))throw Error('Unload failed')
}
