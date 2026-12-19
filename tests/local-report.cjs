// Run on an idle development workstation with the matching GRG DLLs.
const {createService}=require('../out/service')
const fs=require('node:fs')
async function run(){
  const service=createService('direct')
  const snapshot=await service.snapshot()
  const modules=new Map()
  const attempts=[]
  for(const device of snapshot.devices){
    const report=device.report
    if(report.error)throw Error(report.error)
    for(const part of [report,...report.components]){
      const dll=part.name||part.lib
      modules.set(dll,{dll,version:part.version,entries:part.symbols.entries})
    }
    const test=await service.methods(device.id)
    attempts.push({device:device.name,dll:test.name,logical:test.logical,calls:[...report.automatic,...test.calls]})
  }
  const list=[...modules.values()]
  const counts={modules:list.length,named:0,resolved:0,called:0}
  for(const mod of list){
    const calls=new Set(attempts.filter(a=>a.dll===mod.dll).flatMap(a=>a.calls.map(c=>c.key)))
    for(const entry of mod.entries){
      entry.invoked=calls.has(entry.key)
      counts.named++
      counts.resolved+=Number(entry.resolved)
      counts.called+=Number(entry.invoked)
      calls.delete(entry.key)
    }
    if(calls.size)throw Error('Unexpected method '+[...calls])
  }
  const xfs=await createService('xfs').snapshot()
  const result={time:new Date(),scope:'开发机检测，调用返回不等于业务成功',counts,xfs:xfs.diagnostic,attempts,modules:list}
  fs.mkdirSync('release',{recursive:true})
  fs.writeFileSync('release/GRG-'+require('../package.json').version+'-report.json',JSON.stringify(result,null,2))
  console.log(counts,xfs.diagnostic)
  for(const attempt of attempts)console.log(attempt.logical,attempt.calls.map(c=>c.key+'='+c.rc).join(', '))
  if(counts.named!==counts.resolved)process.exitCode=1
}
run().catch(error=>{console.error(error);process.exitCode=1})
