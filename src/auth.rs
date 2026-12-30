// The system browser owns provider credentials. Only a short-lived, private
// localhost listener receives the Firebase session, never a URL query string.
use std::{io::{Read,Write},net::{TcpListener,TcpStream},time::{Duration,Instant}};
const PAGE:&str=include_str!("signin.html");
const CONFIG:&str=include_str!(concat!(env!("OUT_DIR"),"/thrifty-config.json"));

fn handle(mut socket:TcpStream,host:&str,nonce:&str,page:&str)->Option<String>{
    socket.set_read_timeout(Some(Duration::from_secs(3))).ok()?;
    socket.set_write_timeout(Some(Duration::from_secs(3))).ok()?;
    let mut data=Vec::new();
    let mut buf=[0u8;4096];
    let deadline=Instant::now()+Duration::from_secs(5);
    let mut receive=|data:&mut Vec<u8>|{
        if Instant::now()>deadline||data.len()>=32768{return None}
        let n=socket.read(&mut buf).ok()?;
        if n==0{return None}
        data.extend_from_slice(&buf[..n]);Some(())
    };
    let end=loop{
        receive(&mut data)?;
        if let Some(i)=data.windows(4).position(|s|s==b"\r\n\r\n"){break i+4}
    };
    let header=std::str::from_utf8(&data[..end]).ok()?.to_owned();
    let get=|key:&str|header.lines().filter_map(|s|s.split_once(':')).find(|(k,_)|k.eq_ignore_ascii_case(key)).map(|(_,v)|v.trim());
    if get("Host")?!=host{return None}
    let result=match header.lines().next()?{
        "GET / HTTP/1.1"=>None,
        "POST /session HTTP/1.1"=>{
            if get("Origin")?!=format!("http://{host}")||get("X-Moneyboard")?!=nonce||get("Content-Type")?!="application/json"{return None}
            let n:usize=get("Content-Length")?.parse().ok()?;
            if !(2..=24576).contains(&n){return None}
            while data.len()<end+n{receive(&mut data)?;}
            Some(String::from_utf8(data[end..end+n].to_vec()).ok()?)
        },
        _=>return None
    };
    let body=if result.is_some(){"OK"}else{page};
    write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Frame-Options: DENY\r\nContent-Security-Policy: default-src 'none'; script-src 'self' 'unsafe-inline' https://www.gstatic.com https://apis.google.com; style-src 'unsafe-inline'; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com; frame-src https://{}.firebaseapp.com; base-uri 'none'; frame-ancestors 'none'\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{}",env!("FIREBASE_PROJECT"),body.len(),body).ok()?;
    result
}

#[tauri::command]
pub async fn provider_login(provider:String)->Result<String,String>{
    if !matches!(provider.as_str(),"google"|"apple"){return Err("Unsupported provider".into())}
    tauri::async_runtime::spawn_blocking(move||{
        let server=TcpListener::bind("127.0.0.1:0").map_err(|_|"Cannot start local sign-in.")?;
        server.set_nonblocking(true).map_err(|_|"Cannot start local sign-in.")?;
        let host=format!("localhost:{}",server.local_addr().map_err(|_|"Local address unavailable.")?.port());
        let mut bytes=[0u8;32];
        std::fs::File::open("/dev/urandom").and_then(|mut f|f.read_exact(&mut bytes)).map_err(|_|"Cannot start sign-in.")?;
        let nonce=bytes.iter().map(|x|format!("{x:02x}")).collect::<String>();
        let page=PAGE.replace("PUBLIC_CONFIG",CONFIG.trim()).replace("PROVIDER_NAME",&provider);
        if !std::process::Command::new("/usr/bin/open").arg(format!("http://{host}/#{nonce}")).status().map_err(|_|"Cannot open browser.")?.success(){return Err("Cannot open browser.".into())}
        let start=Instant::now();
        while start.elapsed()<Duration::from_secs(180){
            match server.accept(){
                Ok((socket,_))=>if let Some(data)=handle(socket,&host,&nonce,&page){return Ok(data)},
                Err(e) if e.kind()==std::io::ErrorKind::WouldBlock=>std::thread::sleep(Duration::from_millis(50)),
                Err(_)=>return Err("Browser sign-in interrupted.".into())
            }
        }
        Err("Sign-in expired. Please retry.".into())
    }).await.map_err(|_|"Sign-in interrupted.")?
}

#[cfg(test)]
mod tests {
    use super::*;
    fn callback(origin:&str,key:&str)->Option<String>{
        let listener=TcpListener::bind("127.0.0.1:0").unwrap();
        let mut client=TcpStream::connect(listener.local_addr().unwrap()).unwrap();
        write!(client,"POST /session HTTP/1.1\r\nHost: localhost:1234\r\nOrigin: {origin}\r\nX-Moneyboard: {key}\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n{{}}").unwrap();
        handle(listener.accept().unwrap().0,"localhost:1234","expected","")
    }
    #[test]
    fn accepts_only_matching_local_session(){
        assert_eq!(callback("https://example.org","expected"),None);
        assert_eq!(callback("http://localhost:1234","different"),None);
        assert_eq!(callback("http://localhost:1234","expected"),Some("{}".into()));
    }
}
