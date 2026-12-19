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

assert.throws(()=>instance.run('iInit'))
assert.throws(()=>instance.run('iReadTrack'))
let saved
const reader=methods.session({proto:s=>s,call(key,proto,h,arg){
  if(key==='hOpenLogicDevice')return 42
  assert.equal(h,42)
  if(key==='vCloseLogicDevice')return
  if(key==='iInit'){assert.equal(arg,1);return 0}
  assert.equal(key,'iReadTrack')
  assert.equal(arg[0],245)
  saved=arg
  arg.write('test-only',1)
  arg[130]=0xff
  arg[384]=0x80
  return 0
}},'RFIDCDev','f36ae6539aa742289be4ae3b7276bef6412d660a5e433feb7097ac1cd8e90661',n=>n,'IDCARDREADER')
assert.equal(reader.run('iInit').opened,true)
const data=reader.run('iReadTrack')
assert.deepEqual(data.calls[0].segmentBytes,[9,0,0])
const [first,second,third]=data.calls[0].rawHex
assert.equal(first,Buffer.from('test-only').toString('hex').padEnd(256,'0'))
assert.equal(second,'00ff'.padEnd(256,'0'))
assert.equal(third,'80'.padStart(256,'0'))
assert.equal(saved.some(Boolean),false)
assert.equal(reader.run('close').opened,false)
assert.equal(reader.run('iReadTrack').opened,false)

console.log('32-bit FFI and independent direct method dispatch passed')
