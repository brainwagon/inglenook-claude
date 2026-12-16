const fs=require('fs');let src=fs.readFileSync('src/b_track.js','utf8');src=src.split('// lateral offset')[0]+'// lateral offset'+src.split('// lateral offset')[1].split('function worldAt')[0];
eval(src+';global.buildRoutes=buildRoutes;global.TRACK=TRACK;');
buildRoutes();console.log('J1',TRACK.J1,'J2',TRACK.J2,'uc',TRACK.uc.map(x=>x.toFixed(1)),'ubuf',TRACK.ubuf.map(x=>x.toFixed(1)));
for(let r=1;r<=3;r++){const e=TRACK.routes[r].at(TRACK.ubuf[r]);const c=TRACK.routes[r].at(TRACK.uc[r]);console.log(r,'buf',e.x.toFixed(1),e.y.toFixed(2),'clr',c.x.toFixed(1),c.y.toFixed(2));}
