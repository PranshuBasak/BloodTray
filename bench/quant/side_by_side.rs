// Put into a throwaway copy of QUANT's source by prepare.sh, so that both programs are timed around
// the same call: the one that their own pages make when the button is pressed. QUANT's code and its
// release profile stay as they are.
//
// QUANT.exe --side-by-side <group> <kind> <option> <source> <folder> <times>
// prints one line per run: the time in ns, then what came of it.
use super::*;
use std::sync::atomic::{AtomicBool, AtomicUsize};
use std::time::Instant;

fn mark(text: &str) -> String {
    // FNV-1a, enough to see whether both programs give the same text.
    let mut h = 0xcbf29ce484222325u64;
    for b in text.bytes() {
        h = (h ^ b as u64).wrapping_mul(0x100000001b3);
    }
    format!("{} {h:016x}", text.len())
}

pub fn run() -> bool {
    let a: Vec<String> = std::env::args().skip(1).collect();
    if a.first().map(String::as_str) != Some("--side-by-side") {
        return false;
    }
    let (group, kind, option, source, folder) = (&a[1], &a[2], &a[3], &a[4], std::path::Path::new(&a[5]));
    let times: usize = a[6].parse().unwrap();
    let off = AtomicBool::new(false);
    let text = if group == "text" { std::fs::read_to_string(source).unwrap() } else { String::new() };
    for _ in 0..times {
        let since = Instant::now();
        let came = match group.as_str() {
            "text" => {
                let made = tools::transform(kind, &text, option, 10., true);
                let ns = since.elapsed().as_nanos();
                println!("{ns} {}", mark(&made.unwrap_or_default()));
                continue;
            }
            "job" => {
                let job = quant::engine::Job { kind: kind.clone(), source: source.clone(), option: option.clone() };
                match quant::engine::process_many(job, folder, &off) {
                    Ok(made) => made.iter().map(|p| p.display().to_string()).collect::<Vec<_>>().join("|"),
                    Err(e) => format!("ERROR {e}"),
                }
            }
            "scan" => {
                let tree = storage::Tree::scan_with_status(source.into(), &off, &AtomicUsize::new(0), &Default::default(), false).unwrap();
                format!("{} items {} bytes", tree.nodes.len() - 1, tree.nodes[0].size)
            }
            "twins" => {
                let found = quant::workshop::duplicates(std::path::Path::new(source), kind == "near", &off).unwrap();
                format!("{} files {} groups", found.checked, found.groups.len())
            }
            _ => panic!("group"),
        };
        println!("{} {came}", since.elapsed().as_nanos());
    }
    true
}
