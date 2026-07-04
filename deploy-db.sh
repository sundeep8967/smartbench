#!/bin/bash

# =========================================================================
# Supabase Local Deployment Pipeline
# This script securely pushes your local database migrations to your
# remote environments (Dev, UAT, Prod) without exposing keys to GitHub.
# =========================================================================

echo "🚀 Starting Local Supabase Database Deployment..."
echo "Select the environment you want to push your migrations to:"
echo "  1) Development / UAT (fgiiiaaladescndihyqn)"
echo "  2) Production (wsfvkzwkoeernbftbqat)"
echo "  3) Cancel"
read -p "Enter choice (1-3): " choice

case $choice in
  1)
    ENV_NAME="Dev/UAT"
    PROJECT_REF="fgiiiaaladescndihyqn"
    DB_URL="postgresql://postgres.[YOUR_DEV_REF]:[PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"
    ;;
  2)
    ENV_NAME="Production"
    PROJECT_REF="wsfvkzwkoeernbftbqat"
    DB_URL="postgresql://postgres.[YOUR_PROD_REF]:[PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"
    ;;
  3)
    echo "Deployment cancelled."
    exit 0
    ;;
  *)
    echo "Invalid choice. Exiting."
    exit 1
    ;;
esac

echo ""
echo "Preparing to deploy to **$ENV_NAME**..."
echo "To safely push without storing keys, please enter your $ENV_NAME database password:"
read -s DB_PASSWORD

# Export the password so the CLI can use it securely in memory
export SUPABASE_DB_PASSWORD=$DB_PASSWORD

echo ""
echo "Pushing migrations to $ENV_NAME..."

# Link to the correct project (this ensures the CLI knows which project is active)
npx supabase link --project-ref $PROJECT_REF --password $DB_PASSWORD

# Push all unapplied migrations to the linked database
npx supabase db push

if [ $? -eq 0 ]; then
  echo "✅ Successfully deployed migrations to $ENV_NAME!"
else
  echo "❌ Deployment failed. Please check the error above."
  echo "If it says 'duplicate key value violates unique constraint', you may need to run:"
  echo "npx supabase migration repair --status applied <MIGRATION_ID>"
fi

# Clean up memory
unset SUPABASE_DB_PASSWORD
