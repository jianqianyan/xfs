const assert=require('node:assert/strict')
const k=require('./ffi/node_modules/koffi')
assert.equal(process.arch,'ia32')
assert.equal(k.sizeof('void *'),4)
assert.equal(k.load('kernel32.dll').func('uint32_t __stdcall GetCurrentProcessId()')(),process.pid)
const methods=require('./methods.cjs')
const symbols=[]
const fake={proto:()=>null,call:key=>{symbols.push(key);return 1}}
const instance=methods.session(fake,'RFIDCDev','f36ae6539aa742289be4ae3b7276bef6412d660a5e433feb7097ac1cd8e90661',n=>n,'ICCardReader')
assert.equal(instance.run('open').opened,true)
instance.run('version')
instance.run('status')
instance.run('close')
assert.deepEqual(symbols,['hOpenLogicDevice','iGetVersionInfo','iGetDevStatus','vCloseLogicDevice'])
assert.throws(()=>instance.run('unknown'))

console.log('32-bit FFI and independent direct method dispatch passed')
