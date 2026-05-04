fn main() {
    // Force a rebuild whenever the bundled icons change. Without this, Cargo
    // doesn't notice that the .icns / .png assets embedded by tauri-build have
    // been regenerated (e.g. after `pnpm build:icons`), and the dock keeps
    // showing the previous icon until something else triggers a recompile.
    println!("cargo:rerun-if-changed=icons");
    println!("cargo:rerun-if-changed=icons/icon.icns");
    println!("cargo:rerun-if-changed=icons/icon.ico");
    println!("cargo:rerun-if-changed=icons/icon.png");

    tauri_build::build()
}
