const fs=require('fs');eval(fs.readFileSync('src/solver_core.js','utf8')+';global.SolverCore=SolverCore;');
const S=SolverCore();console.log('states',S.size,'ms',S.buildMs);
// random puzzles histogram
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const dists=[[5,3,0],[5,0,3],[5,2,1],[5,1,2],[4,3,1],[4,1,3],[4,2,2],[3,3,2],[3,2,3],[2,3,3]];
const hist={};
for(let i=0;i<5000;i++){const w=shuffle(['1','2','3','4','5','0','0','0']);const d=dists[Math.floor(Math.random()*dists.length)];
const st=['',w.slice(0,d[0]).join(''),w.slice(d[0],d[0]+d[1]).join(''),w.slice(d[0]+d[1]).join('')];const v=S.value(st);hist[v]=(hist[v]||0)+1;
if(i==0){console.log(st,v,JSON.stringify(S.solution(st)));}}
console.log(hist);
