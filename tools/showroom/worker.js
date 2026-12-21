// Inlined in a dedicated worker by pack.cjs. No network requests.
onmessage = ({data:buffer}) => {
  try {
    const movie = MP4Box.createFile()
    movie.onError = message => postMessage({error:String(message)})
    movie.onReady = info => {
      const track = info.videoTracks[0]
      const n = track.nb_samples, fps = Math.round(n * track.timescale / track.duration)
      postMessage({meta:true,n,fps})
      const avcC = movie.getTrackById(track.id).mdia.minf.stbl.stsd.entries[0].avcC
      const stream = new DataStream(undefined,0,DataStream.BIG_ENDIAN)
      avcC.write(stream)
      const canvas = new OffscreenCanvas(1280,720)
      const ctx = canvas.getContext('2d',{alpha:false})
      let sent=0
      const fail = err => postMessage({error:String(err)})
      const decoder = new VideoDecoder({
        error:fail,
        output(frame) {
          const i = Math.round(frame.timestamp * fps / 1e6)
          ctx.drawImage(frame,0,0,1280,720)
          frame.close()
          canvas.convertToBlob({type:'image/jpeg',quality:.86}).then(blob=>{
            postMessage({i,blob})
            if (++sent === n) postMessage({done:true})
          }).catch(fail)
        }
      })
      decoder.configure({codec:track.codec, codedWidth:track.video.width, codedHeight:track.video.height,
        description:stream.buffer.slice(8)})
      movie.onSamples = (_,__,samples) => {
        // The MP4 edit list offsets the first presentation timestamp for B-frames.
        const origin = Math.min(...samples.map(s => s.cts))
        for(const s of samples) decoder.decode(new EncodedVideoChunk({
          type:s.is_sync?'key':'delta', timestamp:Math.round((s.cts-origin)*1e6/s.timescale),
          duration:Math.round(s.duration*1e6/s.timescale),data:s.data
        }))
        decoder.flush().then(()=>decoder.close()).catch(fail)
      }
      movie.setExtractionOptions(track.id,null,{nbSamples:1e6})
      movie.start()
    }
    buffer.fileStart=0
    movie.appendBuffer(buffer)
    movie.flush()
  } catch(e) { postMessage({error:String(e)}) }
}
