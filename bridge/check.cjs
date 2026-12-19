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
