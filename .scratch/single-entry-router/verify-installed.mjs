import { createProvider } from 'file:///C:/Users/Administrator/.dsh-beta/profiles/desktop/node_modules/dsh-mattpocock-skills/index.js'
const p = createProvider()
const list = await p.list()
const modelVisible = list.filter(s => s.invocation.modelInvocable).map(s => s.name)
const am = await p.get({ name: 'ask-matt' })
const tdd = await p.get({ name: 'tdd' })
console.log(JSON.stringify({
  total: list.length,
  modelVisible,
  allUserInvocable: list.every(s => s.invocation.userInvocable),
  askMattStartsWithProtocol: am.content.startsWith('## 按需加载协议'),
  askMattHasUpstreamBody: am.content.includes('# Ask Matt'),
  askMattLength: am.content.length,
  tddHasProtocol: tdd.content.includes('按需加载协议'),
  tddLength: tdd.content.length,
  resourceBase: am.resourceBase.path,
}, null, 1))
