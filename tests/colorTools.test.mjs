import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCube,sampleLut,curveValue,normalizeCurves,curvesActive} from '../src/lib/colorTools.ts';
import {normalizeLayerStyle,processLayerPixels} from '../src/lib/layerStyle.ts';
const cube='TITLE "Identity"\nLUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n';
test('parses RGB-fastest .cube data and interpolates exact identity',()=>{
 const lut=parseCube(cube);assert.equal(lut.size,2);assert.equal(lut.name,'Identity');
 for(const p of [[0,0,0],[1,1,1],[.22,.63,.81],[1,0,0]])assert(sampleLut(lut,...p).every((v,i)=>Math.abs(v-p[i])<1e-8));
 assert.throws(()=>parseCube(cube+'1 1 1\n'));assert.throws(()=>parseCube('LUT_3D_SIZE 100\n'));assert.throws(()=>parseCube('LUT_1D_SIZE 2\n'));
});
test('curves, LUT and grading compose and preserve alpha',()=>{
 const curves=normalizeCurves({master:[0,.5,.75,.9,1]});assert(curvesActive(curves));assert.equal(curveValue(curves.master,.25),.5);
 const lut=parseCube(cube.split('\n').map(line=>/^\d/.test(line)?line.split(' ').reverse().join(' '):line).join('\n'));
 const style=normalizeLayerStyle({curves,lut});
 const p=new Uint8ClampedArray([64,0,0,255]);processLayerPixels(p,1,1,style);assert(p[2]>125&&p[2]<130);assert.equal(p[0],0);assert.equal(p[3],255);
});
