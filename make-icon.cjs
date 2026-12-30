const fs=require('fs')
function chunk(key, data){
 const header=Buffer.alloc(8)
 header.write(key)
 header.writeUInt32BE(data.length+8,4)
 return Buffer.concat([header,data])
}
const body=[['ic07',128],['ic08',256],['ic09',512]].map(([key,n])=>chunk(key,fs.readFileSync('target/Moneyboard.iconset/icon_'+n+'x'+n+'.png')))
fs.writeFileSync('Moneyboard.app/Contents/Resources/Moneyboard.icns',chunk('icns',Buffer.concat(body)))
