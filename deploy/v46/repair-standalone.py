#!/usr/bin/env python3
"""Make CI standalone output relocatable; never use an installed server's modules."""
import json
import os
from pathlib import Path
import shutil
import sys

def fail(message):
    raise ValueError(message)

def repair(next_dir, workspace):
    root = Path(next_dir).resolve(strict=True)
    store = (Path(workspace)/'node_modules/.pnpm').resolve(strict=True)
    standalone = root/'standalone/node_modules/.pnpm'
    if not standalone.is_dir() or standalone.is_symlink():
        fail('Expected standalone pnpm store')
    changed = []
    # An untraced convenience symlink in Next's flattened pnpm directory.
    broken = standalone/'node_modules/supports-color'
    if broken.is_symlink() and not broken.exists():
        if os.readlink(broken) != '../supports-color@7.2.0/node_modules/supports-color':
            fail('Unexpected supports-color alias')
        version_root = 'supports-color@7.2.0/node_modules'
        src = store/version_root/'supports-color'
        dst = standalone/version_root/'supports-color'
        if not src.resolve(strict=True).is_relative_to(store) or src.is_symlink() or dst.exists() or dst.is_symlink():
            fail('Unexpected supports-color package location')
        data = json.loads((src/'package.json').read_text())
        if data.get('name') != 'supports-color' or data.get('version') != '7.2.0' or data.get('dependencies') != {'has-flag':'^4.0.0'}:
            fail('Unexpected supports-color package metadata')
        if any(p.is_symlink() for p in src.rglob('*')):
            fail('Unexpected symlink inside supports-color package')
        dep = standalone/'has-flag@4.0.0/node_modules/has-flag'
        if not dep.resolve(strict=True).is_relative_to(standalone):
            fail('Missing standalone has-flag dependency')
        dp = json.loads((dep/'package.json').read_text())
        if dp.get('name') != 'has-flag' or dp.get('version') != '4.0.0':
            fail('Unexpected has-flag metadata')
        dst.parent.mkdir(parents=True,exist_ok=True)
        shutil.copytree(src,dst)
        sibling = dst.parent/'has-flag'
        if sibling.exists() or sibling.is_symlink():
            fail('Unexpected pre-existing has-flag link')
        sibling.symlink_to(os.path.relpath(dep,sibling.parent))
        changed.append(str(broken.relative_to(root)))
    # Top-level .next traced aliases can reference the workspace store.
    # Retarget only when the exact package already exists inside standalone.
    for link in list(root.rglob('*')):
        if not link.is_symlink():
            continue
        target = Path(os.path.normpath(link.parent / os.readlink(link)))
        if target.is_relative_to(root):
            continue
        if not target.is_relative_to(store) or not link.is_relative_to(root/'node_modules'):
            fail(f'Unexpected external link: {link.relative_to(root)}')
        internal = standalone/target.relative_to(store)
        if not internal.resolve(strict=True).is_relative_to(standalone):
            fail('External package not included in standalone')
        link.unlink()
        link.symlink_to(os.path.relpath(internal,link.parent))
        changed.append(str(link.relative_to(root)))
    for link in root.rglob('*'):
        if link.is_symlink() and not link.resolve(strict=True).is_relative_to(root):
            fail('Non-relocatable link after repair')
    return changed

if __name__ == '__main__':
    for link in repair(sys.argv[1],sys.argv[2]):
        print('RELOCATABLE:',link)
    print('Standalone symlink closure: PASS')
