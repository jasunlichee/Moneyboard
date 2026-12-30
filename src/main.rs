mod auth;
use std::{
    ffi::{c_char, CStr},
    fs, io::Read, os::unix::fs::{OpenOptionsExt, MetadataExt},
    path::{Path, PathBuf},
    process::Command,
};

extern "C" {
    fn extract_pdf(p: *const u8, n: usize) -> *mut c_char;
}

fn extract(data: &[u8]) -> Result<String, String> {
    // Swift returns a strdup allocation or null for locked or unreadable files.
    unsafe {
        let p = extract_pdf(data.as_ptr(), data.len());
        if !p.is_null() {
            let s = CStr::from_ptr(p).to_string_lossy().into_owned();
            libc::free(p.cast());
            return Ok(s);
        }
    }
    Err("Could not read PDF. Use an unlocked statement with selectable text.".into())
}

#[tauri::command]
fn read_pdf(request: tauri::ipc::Request<'_>) -> Result<String, String> {
    match request.body() {
        tauri::ipc::InvokeBody::Raw(data) => extract(data),
        _ => Err("Expected PDF data".into()),
    }
}

fn folder() -> Result<PathBuf, String> {
    let dir = std::env::home_dir().ok_or("Home directory unavailable")?
        .join("Moneyboard").join("Statements");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn is_pdf(name: &str) -> bool {
    !name.starts_with('.') && !name.contains('/') && name.to_ascii_lowercase().ends_with(".pdf")
}

fn version(meta: &fs::Metadata) -> String {
    format!("{}:{}:{}:{}", meta.ino(), meta.len(), meta.mtime(), meta.mtime_nsec())
}

fn list(dir: &Path) -> std::io::Result<Vec<(String,String)>> {
    let mut files = Vec::new();
    for item in fs::read_dir(dir)? {
        let item = item?;
        let Ok(name) = item.file_name().into_string() else {continue};
        if !is_pdf(&name) {continue}
        let meta = item.metadata()?;
        if meta.is_file() {files.push((name,version(&meta)))}
    }
    files.sort();
    Ok(files)
}

#[tauri::command]
async fn statement_files() -> Result<Vec<(String,String)>,String> {
    list(&folder()?).map_err(|e|e.to_string())
}

fn read_file(dir: &Path, name: &str, stamp: &str) -> Result<String,String> {
    if !is_pdf(name) {return Err("Invalid statement filename".into())}
    let mut file = fs::OpenOptions::new().read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(dir.join(name)).map_err(|e|e.to_string())?;
    let meta = file.metadata().map_err(|e|e.to_string())?;
    if !meta.is_file() || version(&meta)!=stamp {return Err("File changed during import".into())}
    let mut data = Vec::new();
    const LIMIT:u64 = 50*1024*1024;
    (&mut file).take(LIMIT+1).read_to_end(&mut data).map_err(|e|e.to_string())?;
    if data.len() as u64 > LIMIT {return Err("PDF exceeds 50 MB".into())}
    if version(&file.metadata().map_err(|e|e.to_string())?)!=stamp {
        return Err("File changed during import".into())
    }
    extract(&data)
}

#[tauri::command]
async fn folder_pdf(name:String,stamp:String) -> Result<String,String> {
    read_file(&folder()?, &name, &stamp)
}

#[tauri::command]
fn open_folder() -> Result<(),String> {
    let status = Command::new("/usr/bin/open").arg(folder()?).status().map_err(|e|e.to_string())?;
    if status.success() {Ok(())} else {Err("Could not open Finder".into())}
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![auth::provider_login, read_pdf, statement_files, folder_pdf, open_folder])
        .run(tauri::generate_context!()).unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn folder_changes() {
        let dir=std::env::temp_dir().join(format!("moneyboard-test-{}",std::process::id()));
        fs::create_dir(&dir).unwrap();
        fs::write(dir.join(".partial.pdf"),"").unwrap();
        fs::write(dir.join("notes.txt"),"").unwrap();
        std::os::unix::fs::symlink("notes.txt",dir.join("link.pdf")).unwrap();
        assert!(list(&dir).unwrap().is_empty());
        fs::write(dir.join("Bank.PDF"),"in progress").unwrap();
        let files=list(&dir).unwrap();
        assert_eq!(files.len(),1);
        fs::write(dir.join("Bank.PDF"),"complete").unwrap();
        assert_ne!(files,list(&dir).unwrap());
        assert!(read_file(&dir,"Bank.PDF",&files[0].1).is_err());
        assert!(!is_pdf("../outside.pdf"));
        fs::remove_dir_all(dir).unwrap();
    }
}
