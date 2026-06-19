#!/bin/bash
# Run this script to revert the temporary marketing page changes.

echo "Reverting temporary marketing page changes..."

# 1. Remove the current marketing page at the root
rm src/app/page.tsx

# 2. Move the original redirect page from /app back to the root
mv src/app/app/page.tsx src/app/page.tsx

# 3. Remove the now-empty /app directory
rm -rf src/app/app

echo "Successfully reverted to the original routing (root / redirects to /login)!"
