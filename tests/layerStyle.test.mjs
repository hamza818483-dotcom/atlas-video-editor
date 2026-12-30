import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeLayerStyle,maskAlpha,processLayerPixels,DEFAULT_MASK,DEFAULT_CHROMA,hasLayerProcessing} from '../src/lib/layerStyle.ts';
import {normalizeClip} from '../src/lib/editorApi.ts';
test('legacy clip needs no processing; malicious or malformed properties are bounded',()=>{
 assert.equal(hasLayerProcessing(normalizeLayerStyle(undefined)),false);
 const style=normalizeLayerStyle({crop:{left:500},blend:'invalid',grade:{exposure:100},mask:{shape:'ellipse',width:-50,invert:true},chroma:{color:'bad'}});
 assert.equal(style.crop.left,49);assert.equal(style.blend,'source-over');assert.equal(style.grade.exposure,3);assert.equal(style.mask.width,1);assert.equal(style.chroma.color,'#00ff00');
 const c=normalizeClip({id:'c',layerStyle:style});assert.deepEqual(c.layerStyle,style);
});
test('crop, rectangle, ellipse, expansion, feather and inversion affect alpha',()=>{
 const crop=normalizeLayerStyle({crop:{left:20}});assert.equal(maskAlpha(10,50,100,100,crop),0);assert.equal(maskAlpha(30,50,100,100,crop),1);
 const mask=normalizeLayerStyle({mask:{...DEFAULT_MASK,width:40,height:40,feather:10}});
 assert.equal(maskAlpha(50,50,100,100,mask),1);assert.equal(maskAlpha(5,5,100,100,mask),0);assert.equal(maskAlpha(70,50,100,100,mask),.5);
 const ellipse=normalizeLayerStyle({mask:{...DEFAULT_MASK,shape:'ellipse',width:40,height:40}});assert.equal(maskAlpha(68,68,100,100,ellipse),0);
 const expanded=normalizeLayerStyle({mask:{...ellipse.mask,expansion:10}});assert.equal(maskAlpha(68,68,100,100,expanded),1);
 const invert=normalizeLayerStyle({mask:{...ellipse.mask,invert:true}});assert.equal(maskAlpha(50,50,100,100,invert),0);
});
test('chroma key clears target colour and preserves distant foreground',()=>{
 const pixels=new Uint8ClampedArray([0,255,0,255,255,0,0,255]);
 processLayerPixels(pixels,2,1,normalizeLayerStyle({chroma:DEFAULT_CHROMA}));assert.equal(pixels[3],0);assert.equal(pixels[7],255);assert.equal(pixels[4],255);
});
test('SDR correction changes exposure, desaturation and temperature without altering alpha',()=>{
 const pix=new Uint8ClampedArray([64,64,64,255,100,80,60,128]);
 processLayerPixels(pix,2,1,normalizeLayerStyle({grade:{exposure:1}}));assert.equal(pix[0],128);assert.equal(pix[7],128);
 const grey=new Uint8ClampedArray([180,90,40,255]);processLayerPixels(grey,1,1,normalizeLayerStyle({grade:{saturation:-100}}));assert.equal(grey[0],grey[1]);assert.equal(grey[1],grey[2]);
 const warm=new Uint8ClampedArray([128,128,128,255]);processLayerPixels(warm,1,1,normalizeLayerStyle({grade:{temperature:40}}));assert(warm[0]>warm[2]);
});
