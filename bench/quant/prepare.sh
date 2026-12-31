# usage: bash bench/quant/prepare.sh <QUANT source folder> <new folder>
# Copies QUANT's source and adds the timing entry to the copy. Then, in the copy:
#   <BloodTray>\tools\b.cmd cargo build --release --bin QUANT
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
cp -r "$1" "$2"
cp "$HERE/side_by_side.rs" "$2/src/"
cd "$2"
sed -i 's/^fn transform(id: &str/pub(crate) fn transform(id: \&str/' src/tools.rs
sed -i 's/^struct \(Tree\|Entry\|Progress\) /pub(crate) struct \1 /; s/^    fn scan_with_status(/    pub(crate) fn scan_with_status(/; s/^    nodes: Vec<Entry>/    pub(crate) nodes: Vec<Entry>/; s/^    size: u64,/    pub(crate) size: u64,/' src/storage.rs
sed -i 's/^mod tools;/mod tools;\nmod side_by_side;/; s/^fn main() -> eframe::Result {/fn main() -> eframe::Result {\n    if side_by_side::run() {\n        return Ok(());\n    }/' src/main.rs
# Its C++ is built with the SDK that tools\b.cmd sets, not with the first one found on the PC. None of
# what is timed is in the C++.
sed -i 's/^\( *\)build\.include(dir);/\1let _ = dir;/' build.rs
