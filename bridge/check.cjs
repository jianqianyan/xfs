const assert=require('node:assert/strict')
const k=require('./ffi/node_modules/koffi')
const {query}=require('../out/worker')
const {match}=require('../out/registry')
const fixture=require('../tests/profile.json')
const rows=match(fixture.map(([n,p])=>'HKEY_USERS\\.DEFAULT\\XFS\\LOGICAL_SERVICES\\'+n+'\n Provider REG_SZ '+p).join('\n'))
assert.equal(fixture.length,11)
assert.equal(rows.flatMap(d=>d.found).length,11)
const result=Buffer.alloc(34),payload=Buffer.alloc(2)
result.writeUInt32LE(Number(k.address(payload)),30)
payload.writeUInt16LE(6)
const events=[]
const api={
 WFSStartUp:()=>0,
 WFSOpen:(name,app,id,trace,timeout,range,v,spi,h)=>{h.writeUInt16LE(42);return 0},
 WFSGetInfo:(h,c,info,t,out)=>{assert.equal(h,42);assert.equal(c,201);out.writeUInt32LE(Number(k.address(result)));return 0},
 WFSFreeResult:()=>events.push('free')&&0,
 WFSClose:()=>events.push('close')&&0,
 WFSCleanUp:()=>events.push('cleanup')&&0
}
assert.equal(query(api,'IDCARDREADER',201).code,6)
assert.deepEqual(events.splice(0),['free','close','cleanup'])
result.writeInt32LE(-48,22)
assert.throws(()=>query(api,'IDCARDREADER',201),/-48/)
assert.deepEqual(events.splice(0),['free','close','cleanup'])
assert.throws(()=>query({...api,WFSOpen:()=>-1},'IDCARDREADER',201),/WFSOpen/)
assert.deepEqual(events,['cleanup'])
console.log('11 aliases, x86 packed pointers, HRESULT and cleanup passed')

const addresses=[]
function address(buf){addresses.push(buf);return Number(k.address(buf))}
const list=Buffer.alloc(8),item=Buffer.alloc(12)
list.writeUInt32LE(address(item))
result.writeInt32LE(0,22)
result.writeUInt32LE(address(list),30)
const idData=Buffer.from('Name=DEMO_PERSON|IDCardNo=TEST_ONLY|Sex=demo')
item.writeUInt16LE(1)
item.writeUInt32LE(idData.length,4)
item.writeUInt32LE(address(idData),8)
let expectedInput=1
api.WFSExecute=(h,cmd,input,timeout,out)=>{
  assert.equal(h,42)
  assert.equal(cmd,expectedInput?207:1501)
  assert.equal(input.readUInt32LE(),expectedInput)
  assert.equal(timeout,15000)
  out.writeUInt32LE(address(result))
  return 0
}
events.length=0
const identity=query(api,'IDCARDREADER',201,'read',0)
assert.deepEqual(identity.present,['Name','Sex','IDCardNo'])
assert.doesNotMatch(JSON.stringify(identity),/TEST_ONLY|DEMO_PERSON/)
assert.deepEqual(events.splice(0),['free','close','cleanup'])
item.writeUInt16LE(1,2)
assert.throws(()=>query(api,'IDCARDREADER',201,'read',0),/读卡数据状态/)
assert.deepEqual(events.splice(0),['free','close','cleanup'])
expectedInput=8
item.writeUInt16LE(8)
item.writeUInt16LE(0,2)
assert.equal(query(api,'ICCardReader',201,'read',1).atrBytes,idData.length)
expectedInput=0
const barcode=Buffer.alloc(6)
barcode.writeUInt16LE(5)
barcode.writeUInt32LE(address(idData),2)
item.writeUInt32LE(address(barcode),2)
assert.equal(query(api,'BCR',1501,'read',2).bytes,5)
barcode.fill(0)
assert.throws(()=>query(api,'BCR',1501,'read',2),/扫码数据为空/)
const sensors=Buffer.alloc(68)
sensors.writeUInt16LE(8)
sensors.writeUInt16LE(5,66)
result.writeUInt32LE(address(sensors),30)
api.WFSGetInfo=(h,c,info,t,out)=>{assert.equal(c,802);out.writeUInt32LE(address(result));return 0}
assert.equal(query(api,'SIU',801,'caps',4).sensorCapabilities[31],5)
console.log('IDC, ATR, barcode, SIU, cleanup and redaction fixtures passed')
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
