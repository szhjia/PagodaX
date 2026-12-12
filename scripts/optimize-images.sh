#!/bin/sh
set -eu
# Source artwork stays local; the model and painted layers are generated separately.
source_dir=${1:-artwork-source}
mkdir -p public/assets
cwebp -quiet -lossless -m 6 -metadata none "$source_dir/pagoda-vehicle-mark.png" -o public/assets/pagoda-vehicle-mark.webp
