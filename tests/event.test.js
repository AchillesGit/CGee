import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../database.js'
import { access } from 'node:fs/promises'
import { defaultPlan, parseMinutes, renewPlan, upgradePlan } from '../games.js'
import { content } from '../views.js'
let db
before(async () => { db = await database() })
after(async () => { await db.close() })
const eventGame = (index, extra = {}) => ({ ...defaultPlan.games[index - 1], ...extra })
async function room(game) {
  const host = crypto.randomUUID()
  const ids = Array.from({ length: 7 }, () => crypto.randomUUID())
  const code = await db.rpc(host, {action:'create', data:{ ...defaultPlan, games: [game] }})
  const read = async (actor = host, tv = false) => {
    const state = await db.rpc(actor, { room:code, tv })
    if (state?.host && state.stage === 'lobby') {
      state.plan = (await db.rpc(actor, { room:code, resource: 'media', media_key: state.mediaKey })).plan
    }
    return state
  }
  const act = async (action, data = {}, actor = host) => {
    const {stage, num, questionNo, attempt} = await read()
    return db.rpc(actor, {room:code,action,data:{stage,num,questionNo,attempt,...data}})
  }
  for (const [i,id] of ids.entries()) await act('join',{name:'Spieler '+i},id)
  const play = async () => {
    await act('next')
    if (game.mode !== 'all') {
      await act('bet')
      for (const [i,id] of ids.entries()) await act('bid',{value:30-i},id)
      await act('close')
      await act('play',{sides:Object.fromEntries((await read()).players.map(p=>[p.id,p.side]))})
    } else await act('play')
  }
  const pids = ids.map((_, i) => (null))
  for (const [i,p] of (await read()).players.entries()) pids[Number(p.name.split(" ")[1])] = p.id
  return {code,host,ids,pids,read,act,play}
}
test('Full event plan validates; four qualifiers, three jurors, host excluded and fixed candidate names', async () => {
  const host = crypto.randomUUID()
  const code = await db.rpc(host,{action:'create',data:defaultPlan})
  assert.equal((await db.rpc(host,{room:code})).count,11)
  const r = await room(eventGame(3,{ questions:[{question:'Wer?'}] }))
  await assert.rejects(r.act('joinOfficial',{name:'Mariusz'},crypto.randomUUID()), /zweite|zweiten/)
  assert.equal((await r.read()).players.length,7)
  await r.play()
  assert.equal((await r.read()).players.filter(p=>p.side==='single').length,4)
  assert.deepEqual((await r.read()).game.candidates,['Gert','David','Robert','Rouven','Leon','Jonas','Luis','Mari','Luca'])
  for (const [i,id] of r.ids.slice(0,6).entries()) await r.act('vote',{value:i===0 ? 1 : 0},id)
  await assert.rejects(r.act('vote',{value:0}), /Spielleitung stimmt/)
  const hidden = await r.read(r.ids[6])
  assert.equal(hidden.event.vote,null)
  assert.equal(hidden.event.officialVotes,null)
  assert.ok(hidden.players.filter(p=>!p.mine).every(p=>p.reply===null))
  await r.act('vote',{value:0},r.ids[6])
  const revealed = await r.read()
  assert.equal(revealed.stage,'review')
  const html = content(revealed)
  assert.match(html,/Jury-Stimmen: <b>Gert \(3\)</)
  assert.equal(html.match(/\+3 Treffer/g).length,3)
  assert.equal(html.match(/>Kein Treffer</g).length,1)
  assert.equal(revealed.players.find(p=>p.id===r.pids[0]).hits,0)
  assert.equal(revealed.players.find(p=>p.id===r.pids[1]).hits,3)
  await r.act('nextQuestion')
  assert.equal((await r.read()).stage,'tiebreak')
  await r.act('resolveTie',{winner:r.pids[1]})
  const scored = await r.read()
  assert.equal(scored.players.find(p=>p.id===r.pids[1]).points,12)
  assert.ok(scored.players.filter(p=>!p.side).every(p=>p.chips===100))
})
test('Event bids are limited by the balance only, no free chips; fixed wins do not multiply bids', async () => {
  const r = await room(eventGame(4))
  await r.act('next'); await r.act('bet')
  for (const value of [0,101,-1,1.5]) await assert.rejects(r.act('bid',{value},r.ids[0]),/ungültig/)
  for (const [i,id] of r.ids.entries()) await r.act('bid',{value:100-i},id)
  await r.act('close')
  await r.act('play',{sides:Object.fromEntries((await r.read()).players.map(p=>[p.id,p.side]))})
  await r.act('score',{winner:'A'})
  assert.equal((await r.read()).players.find(p=>p.id===r.pids[0]).points,10)
  assert.equal((await r.read()).players.find(p=>p.id===r.pids[0]).chips,0)
  await r.act('standings')
  await r.act('adjust',{id:r.pids[0],chips:0,points:10})
  // A fresh room with a zero balance obtained through a completed round cannot receive a free chip.
  assert.equal((await r.read()).freeChip,false)
})
test('Saboteur supports nobody, one winner, two split winners and undo', async () => {
  const r = await room(eventGame(2))
  await r.play(); await r.act('score',{winners:[]})
  assert.ok((await r.read()).players.every(p=>p.points===0))
  await r.act('undo')
  await assert.rejects(r.act('score',{winners:r.pids.slice(0,3)}),/Zu viele/)
  await r.act('score',{winners:r.pids.slice(0,2)})
  assert.deepEqual((await r.read()).players.slice(0,2).map(p=>p.points),[6,6])
  await r.act('undo'); await r.act('score',{winners:r.pids.slice(0,1)})
  assert.equal((await r.read()).players[0].points,12)
})
test('Buzzer locks concurrent presses, assigns steal directly, hides songs and stops at target', async () => {
  const r = await room(eventGame(8,{target:1}))
  await r.play()
  assert.equal((await r.read(r.ids[0])).game.answer,undefined)
  assert.equal((await r.read(r.ids[0])).game.question,undefined)
  assert.equal((await r.read(r.host,true)).game.question,undefined)
  assert.equal((await r.read()).game.answer,'Viva la Vida')
  const attempts = await Promise.allSettled(r.ids.slice(0,2).map(id=>r.act('buzz',{},id)))
  assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1)
  const first=(await r.read()).buzzerId
  await r.act('judge',{id:first,correct:false})
  const stolen=await r.read()
  assert.ok(stolen.buzzerId)
  assert.notEqual(stolen.players.find(p=>p.id===stolen.buzzerId).side,stolen.players.find(p=>p.id===first).side)
  await r.act('judge',{id:stolen.buzzerId,correct:true})
  assert.equal((await r.read()).stage,'result')
  assert.deepEqual((await r.read()).players.filter(p=>p.won).map(p=>p.points),[12,12])
})
test('Buzzer two failures, manual Weiter, skipping active buzzers and backup tie',async()=>{
  const r=await room(eventGame(7,{regularCount:1,questions:[{question:'Q1',answer:'A'},{question:'Backup',answer:'B'}]}))
  await r.play(); await r.act('buzz',{},r.ids[0]);
  await r.act('judge',{id:(await r.read()).buzzerId,correct:false})
  await r.act('judge',{id:(await r.read()).buzzerId,correct:false})
  assert.equal((await r.read()).stage,'review')
  assert.equal((await r.read()).questionNo,1)
  await r.act('nextQuestion'); await r.act('buzz',{},r.ids[0]); await r.act('skipQuestion')
  assert.equal((await r.read()).stage,'tiebreak')
  await r.act('resolveTie',{winner:'B'})
  assert.equal((await r.read()).players.find(p=>p.side==='B').points,12)
})
test('Objects grade five per player, reject repeated steps, resolve ties manually', async()=>{
  for (const tied of [false,true]) {
    const r=await room(eventGame(9)); await r.play()
    for (let step=0;step<10;step++) {
      await r.act('objectJudge',{step,correct:step<5||tied})
      if(step===0) await assert.rejects(r.act('objectJudge',{step,correct:true}),/bereits/)
    }
    assert.equal((await r.read()).stage,tied?'tiebreak':'result')
    if(tied) await r.act('resolveTie',{winner:'B'})
    assert.equal((await r.read()).players[0].points,14)
  }
})
test('Laughter counters, per-team undo, winner comparison and manual tie',async()=>{
  const r=await room(eventGame(10)); await r.play()
  await assert.rejects(r.act('laugh',{side:'A'},r.ids[0]),/Spielleitung/)
  await r.act('laugh',{side:'A'}); await r.act('laugh',{side:'B'}); await r.act('undoLaugh',{side:'B'})
  await r.act('completeCounters')
  assert.equal((await r.read()).stage,'result')
  assert.deepEqual((await r.read()).players.filter(p=>p.won).map(p=>p.points),[20,20,20])
  const tie=await room(eventGame(10)); await tie.play(); await tie.act('completeCounters')
  assert.equal((await tie.read()).stage,'tiebreak')
  await tie.act('resolveTie',{winner:'A'})
  assert.equal((await tie.read()).players.filter(p=>p.won).length,3)
})
test('Estimates award 7 to 1 each question with shared ranks, then exact 10/6/3 podium',async()=>{
  const r=await room(eventGame(1,{questions:[{question:'Zahl?',answer:100}]})); await r.play()
  const snapshot=await r.read()
  await new Promise(resolve=>setTimeout(resolve,snapshot.start-snapshot.now+30))
  for(const [i,id] of r.ids.entries()) await r.act('answer',{value:100+i},id)
  assert.equal((await r.read()).stage, "result")
  assert.deepEqual((await r.read()).players.map(p=>p.hits),[7,6,5,4,3,2,1])
  assert.deepEqual((await r.read()).players.map(p=>p.points),[10,6,3,0,0,0,0])
})

test('Podium ties use only tied players, keep question totals, and award distinct places',async()=>{
  const r=await room(eventGame(1,{questions:[{question:'Zahl?',answer:100}]})); await r.play()
  const wait=async()=>{const s=await r.read(); await new Promise(resolve=>setTimeout(resolve,Math.max(0,s.start-s.now)+20))}
  await wait()
  for(const [i,id] of r.ids.entries()) await r.act('answer',{value:i<2 ? 100 : 100+i},id)
  assert.equal((await r.read()).stage,'review')
  assert.equal((await r.read()).event.estimatePending,true)
  await r.act('nextQuestion')
  const tie=await r.read()
  assert.equal(tie.game.question,'Wie hoch ist der Berliner Fernsehturm (in Metern)?')
  assert.deepEqual(tie.event.tiePool.sort(),r.pids.slice(0,2).sort())
  assert.equal((await r.read(r.ids[2])).game.answer,undefined)
  await wait()
  await assert.rejects(r.act('answer',{value:368},r.ids[2]),/weitere/)
  await r.act('answer',{value:367},r.ids[0]); await r.act('answer',{value:368},r.ids[1])
  const result=await r.read()
  assert.equal(result.stage,'result')
  assert.equal(result.players.find(p=>p.id===r.pids[1]).points,10)
  assert.equal(result.players.find(p=>p.id===r.pids[0]).points,6)
  assert.equal(result.players.find(p=>p.id===r.pids[2]).points,3)
  assert.equal(result.players.find(p=>p.id===r.pids[0]).hits,7)
})
test('Unresolved podium ties advance to reserve then permit unique manual places',async()=>{
  const r=await room(eventGame(1,{questions:[{question:'Zahl?',answer:100}]})); await r.play()
  const wait=async()=>{const s=await r.read(); await new Promise(resolve=>setTimeout(resolve,Math.max(0,s.start-s.now)+20))}
  await wait()
  for(const [i,id] of r.ids.entries()) await r.act('answer',{value:i<2?100:100+i},id)
  for(let q=0;q<2;q++) {
    await r.act('nextQuestion'); await wait()
    for(const id of r.ids.slice(0,2)) await r.act('answer',{value:q?155:368},id)
  }
  assert.equal((await r.read()).stage,'tiebreak')
  const places=Object.fromEntries(r.pids.map((id,i)=>[id,i+1]))
  await assert.rejects(r.act('resolvePodium',{places:{...places,[r.pids[1]]:1}}),/eindeutig/)
  await r.act('resolvePodium',{places})
  assert.equal((await r.read()).stage,'result')
  assert.deepEqual((await r.read()).players.slice(0,3).map(p=>p.points),[10,6,3])
})

test('Between-game edits preserve completed games and balances; zero chips prevent another bid',async()=>{
  const r=await room(eventGame(4)); await r.play(); await r.act('score',{winner:'A'}); await r.act('standings')
  await r.act('adjust',{id:r.pids[0],name:'Neuer Name',chips:0,points:42})
  const snapshot=await r.read()
  const plan={...snapshot.plan,games:[...snapshot.plan.games,eventGame(5)]}
  await r.act('configure',{plan})
  assert.equal((await r.read()).players.find(p=>p.id===r.pids[0]).chips,0)
  assert.equal((await r.read()).players.find(p=>p.id===r.pids[0]).points,42)
  const invalid=structuredClone(plan);invalid.games[0].prize=99
  await assert.rejects(r.act('configure',{plan:invalid}),/gespielte/)
  await r.act('next');await r.act('bet')
  await assert.rejects(r.act('bid',{value:1},r.ids[0]),/ungültig/)
  await assert.rejects(r.act('bid',{value:0},r.ids[0]),/ungültig/)
})
test('Default show requires seven players and reserves no names',async()=>{
  const host=crypto.randomUUID()
  const code=await db.rpc(host,{action:'create',data:defaultPlan})
  await db.rpc(crypto.randomUUID(),{room:code,action:'join',data:{name:'Luca'}})
  const snapshot=await db.rpc(host,{room:code})
  await assert.rejects(db.rpc(host,{room:code,action:'next',data:{stage:snapshot.stage,num:snapshot.num}}),/Spieler/)
  const r=await room(eventGame(4))
  await assert.rejects(r.act('join',{name:'Nummer acht'},crypto.randomUUID()),/belegt/)
})
test('Price questions ship with pictures; the price picture stays hidden until the review', async () => {
  const pictured = defaultPlan.games[0].questions.filter(q=>q.image || q.answerImage)
  assert.deepEqual(pictured.map(q=>q.answer),[8000,1650,17,1499,900])
  for (const q of pictured) {
    assert.match(q.image,/-frage\.webp$/)
    assert.equal(q.answerImage,q.image.replace('-frage','-loesung'))
    for (const path of [q.image,q.answerImage]) await access(new URL('../'+path,import.meta.url))
  }
  const r = await room(eventGame(1,{ questions:[pictured[0]] }))
  await r.play()
  const media = async (state) => db.rpc(r.ids[0],{room:r.code,resource:'media',media_key:state.mediaKey})
  const live = await r.read(r.ids[0])
  assert.equal((await media(live)).questionImage,pictured[0].image)
  assert.equal((await media(live)).answerImage,null)
  assert.ok(!JSON.stringify(live).includes('loesung'))
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,live.start-live.now)+50))
  for (const id of r.ids) await r.act('answer',{value:5000},id)
  const review = await r.read(r.ids[0])
  assert.equal(review.stage,'review')
  assert.equal((await media(review)).answerImage,pictured[0].answerImage)
})
test('Reused plans gain missing standard pictures without touching custom ones', () => {
  const [cow] = defaultPlan.games[0].questions
  const renew = (extra) => renewPlan({ games:[{ type:'estimate', questions:[{ question:cow.question, answer:cow.answer, ...extra }] }] }).games[0].questions[0]
  assert.equal(renew({image:'',answerImage:''}).image,cow.image)
  assert.equal(renew({}).answerImage,cow.answerImage)
  assert.equal(renew({image:'assets/show.webp'}).image,'assets/show.webp')
  assert.equal(renew({image:'assets/show.webp'}).answerImage,undefined)
  assert.equal(renew({answer:7000}).image,undefined)
})
test('Durations are typed and shown in decimal minutes',()=>{
  assert.equal(parseMinutes('1,4'),84)
  assert.equal(parseMinutes(' 10.4 '),624)
  assert.equal(parseMinutes('3:45'),225)
  for (const text of ['','abc','-1','1,2,3']) assert.equal(parseMinutes(text),null)
  const old=structuredClone(defaultPlan.games[0])
  old.questions[7].question=old.questions[7].question.replace('Minuten, z. B. 1,4','Minuten:Sekunden, z. B. 3:45')
  assert.equal(renewPlan({games:[old]}).games[0].questions[7].question,defaultPlan.games[0].questions[7].question)
})
test('Saved plans lose the bid cap and the second host',()=>{
  const plan=upgradePlan({...defaultPlan,maxBid:30,hostNames:['Luca','Mariusz']})
  assert.ok(!('maxBid' in plan) && !('hostNames' in plan))
  assert.ok(!('maxBid' in defaultPlan) && !('hostNames' in defaultPlan))
})
