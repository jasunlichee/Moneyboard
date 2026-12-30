fn main(){
let out=std::env::var("OUT_DIR").unwrap();
// Local builds can opt into Thrifty without committing Firebase configuration.
let config = "ui/thrifty-firebase.json";
println!("cargo:rerun-if-changed={config}");
let settings = match std::fs::read_to_string(config) {
    Ok(value) => value,
    Err(e) if e.kind() == std::io::ErrorKind::NotFound => "{}".to_owned(),
    Err(e) => panic!("Cannot read Firebase configuration: {e}"),
};
let config: serde_json::Value = serde_json::from_str(&settings).expect("Invalid Firebase config");
let project = config["projectId"].as_str().unwrap_or("unconfigured");
assert!(project.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'));
println!("cargo:rustc-env=FIREBASE_PROJECT={project}");
std::fs::write(format!("{out}/thrifty-config.json"), settings).unwrap();
assert!(std::process::Command::new("swiftc").args(["-module-cache-path",&format!("{out}/modules"),"-emit-library","-static","extract.swift","-o",&format!("{out}/libpdfkitbridge.a")]).status().unwrap().success());
println!("cargo:rerun-if-changed=extract.swift");
println!("cargo:rustc-link-search={out}");
println!("cargo:rustc-link-search=/usr/lib/swift");
println!("cargo:rustc-link-lib=static=pdfkitbridge");
tauri_build::build()
}
