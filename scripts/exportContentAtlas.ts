import { JOURNEY_COPY, CALCULATION_STAGES } from '../src/data/productJourneyCopy'
import { REPORT_SUPPLEMENT_COPY } from '../src/data/portrait/reportSupplementCopy'
import { writeFileSync, readFileSync } from 'node:fs'
import ts from 'typescript'
import { QUESTION_BANK_V4, ACTS } from '../src/data/questionnaire/questionBankV4'
import { GRAVITIES, PULLS, THEORY_MAPPING } from '../src/data/psychology/model'
import { ATLAS_SIGNATURES } from '../src/data/portrait/cosmicSignatures'
import { CORE_COPY } from '../src/data/portrait/coreGravityCopy'
import { PORTRAIT_RULES } from '../src/data/portrait/portraitRules'
import { COSMIC_CONCEPTS } from '../src/data/cosmos/cosmicConcepts'
import { RELATIONSHIP_COPY_V4, RELATIONSHIP_CONTEXT_COPY_V4, RELATIONSHIP_METRIC_COPY_V4 } from '../src/data/gravityRelationshipCopyV4'
import { PERSONAL_LYRIC_LIBRARY } from '../src/data/personalLyricLibrary'
import { RELATIONSHIP_LYRIC_LIBRARY } from '../src/data/relationshipLyricLibrary'

function chineseLiterals(path:string) {
 const ast=ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,path.endsWith('.vue')?ts.ScriptKind.TSX:ts.ScriptKind.TS)
 const found=new Set<string>()
 const visit=(node:ts.Node)=>{
  if(ts.isStringLiteralLike(node)&&/[\u3400-\u9fff]/.test(node.text)&&node.text.length>=8)found.add(node.text)
  ts.forEachChild(node,visit)
 }
 visit(ast);return [...found]
}
const supplement=[...Object.values(REPORT_SUPPLEMENT_COPY),...chineseLiterals('src/engines/atlas/portraitEngine.ts')]
const bundle={
 schema:QUESTION_BANK_V4.schema,version:'4.0',gravities:GRAVITIES,theoryMapping:THEORY_MAPPING,
 journey:JOURNEY_COPY,calculationStages:CALCULATION_STAGES,questionnaire:QUESTION_BANK_V4,signatures:ATLAS_SIGNATURES,coreCopy:CORE_COPY,
 conditionalCopy:PORTRAIT_RULES,reportSupplement:supplement,concepts:COSMIC_CONCEPTS,
 relationships:{types:RELATIONSHIP_COPY_V4,contexts:RELATIONSHIP_CONTEXT_COPY_V4,metrics:RELATIONSHIP_METRIC_COPY_V4},
 personalTracks:PERSONAL_LYRIC_LIBRARY,relationshipTracks:RELATIONSHIP_LYRIC_LIBRARY,
}
writeFileSync('docs/atlas/content-library.json',JSON.stringify(bundle,null,2))
const lines:string[]=['# PERSONAL GRAVITY · Atlas V4 完整文案库','','本文由当前源码配置导出。唯一题库为 21 题 / 84 个单选选项。包含正式名称、题目选项、个人画像、条件发现、关系文案及主题曲配置。','']
const section=(title:string)=>lines.push('## '+title,'')
const text=(label:string,value:unknown)=>lines.push('**'+label+'**', '',String(value),'')
section('一、七种基础引力')
for(const pull of PULLS){const g=GRAVITIES[pull];lines.push('### '+pull+' · '+g.nameZh+' · '+g.nameEn,'',g.meaning,'')}
section('二、完整题目与选项')
lines.push(QUESTION_BANK_V4.instructions,'')
for(const [i,act] of ACTS.entries()){
 lines.push('### ACT '+(i+1)+' · '+act.title+' · '+act.chinese,'')
 for(const q of QUESTION_BANK_V4.questions.filter(q=>q.act===i+1)){
  lines.push('#### '+q.questionId+' · '+q.title,'',q.scenario,'')
  for(const o of q.options)lines.push('- **'+o.optionId+'** '+o.optionText)
  lines.push('')
 }
}
section('三、八种 Cosmic Signature 完整画像')
for(const sig of Object.values(ATLAS_SIGNATURES)){
 lines.push('### '+sig.englishName+' · '+sig.chineseName,'')
 for(const [key,label] of [['coreDeclaration','核心宣言'],['description','画像正文'],['motivation','深层动力'],['overlooked','容易忽略的一面'],['relationship','关系中的你'],['growth','成长方向'],['shareStatement','分享宣言'],['primaryStructure','主引力结构'],['secondaryStructure','次级引力结构'],['tensionFeature','张力特征']] as const)text(label,sig[key])
}
section('四、七种核心引力深度文案')
for(const pull of PULLS){
 const copy=CORE_COPY[pull];lines.push('### '+pull+' · '+GRAVITIES[pull].nameZh,'')
 for(const [key,label] of [['title','核心标题'],['body','深度解释'],['summary','摘要'],['escape','逃逸速度'],['next','下一轨道'],['statement','个人宣言']] as const)text(label,copy[key])
}
section('五、24 条条件发现文案')
for(const copy of PORTRAIT_RULES){
 lines.push('### '+copy.copyId,'', '**'+copy.title+'**','',copy.body,'')
 text('触发信号',copy.requiredSignals.map(s=>s.observation+' / '+GRAVITIES[s.gravity].nameZh).join('；'))
 text('触发与排除条件',[...copy.triggerRules,...copy.exclusionRules].join('；'))
}
section('六、报告固定补充与兜底文案')
for(const copy of supplement)lines.push('- '+copy)
lines.push('')
section('七、宇宙概念库')
for(const concept of Object.values(COSMIC_CONCEPTS)){
 lines.push('### '+concept.englishName+' · '+concept.chineseName,'')
 text('科学定义',concept.scientificDefinition);text('产品映射',concept.psychologicalMetaphor)
}
section('八、双人关系文案')
for(const [id,copy] of Object.entries(RELATIONSHIP_COPY_V4)){lines.push('### '+id+' · '+copy[0],'',copy[1],'',copy[2],'')}
for(const [id,copy] of Object.entries(RELATIONSHIP_METRIC_COPY_V4))text(id,copy)
for(const [id,copy] of Object.entries(RELATIONSHIP_CONTEXT_COPY_V4))text(id,copy)
section('九、个人主题曲与歌词片段')
for(const [id,pool] of Object.entries(PERSONAL_LYRIC_LIBRARY)){
 lines.push('### '+id,'')
 for(const song of pool){lines.push('#### '+song.artist+' · '+song.songTitle,'');text('片段',song.lyricExcerpt??song.originalNote);text('原创注脚',song.originalNote)}
}
section('十、双人主题曲与歌词片段')
for(const [id,pool] of Object.entries(RELATIONSHIP_LYRIC_LIBRARY)){
 lines.push('### '+id,'')
 for(const song of pool){lines.push('#### '+song.artist+' · '+song.songTitle,'');text('片段',song.lyricExcerpt??song.originalNote);text('原创注脚',song.originalNote)}
}
section('十一、产品流程与加载文案')
for(const [id,copy] of Object.entries(JOURNEY_COPY)){lines.push('### '+id,'','```json',JSON.stringify(copy,null,2),'```','')}
lines.push('### 个人星图加载序列','','```json',JSON.stringify(CALCULATION_STAGES,null,2),'```','')
writeFileSync('docs/atlas/content-library.md',lines.join('\n'))
console.log('Exported complete content library, 21 questions / 84 options / 8 signatures / 24 conditional entries.')
