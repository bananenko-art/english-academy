// Local English recognition fallback. Keep raw microphone audio in memory only.
class MicFrames extends AudioWorkletProcessor {
 constructor(){
  super()
  this.buf=new Float32Array(1024)
  this.pos=0
 }
 process(inputs){
  const channel=inputs[0]?.[0]
  if(channel)for(const sample of channel){
   this.buf[this.pos++]=sample
   if(this.pos===this.buf.length){
    this.port.postMessage(this.buf)
    this.pos=0
   }
  }
  return true
 }
}
registerProcessor('academy-mic',MicFrames)

