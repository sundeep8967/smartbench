-- Custom Postgres Enums
DO 65166 BEGIN
    CREATE TYPE credential_type AS ENUM ('license', 'trade_cert', 'training_cert', 'equipment', 'designation');
EXCEPTION WHEN duplicate_object THEN null; END 65166;

DO 65166 BEGIN
    CREATE TYPE incident_severity AS ENUM ('Warning', 'Critical');
EXCEPTION WHEN duplicate_object THEN null; END 65166;

DO 65166 BEGIN
    CREATE TYPE incident_type AS ENUM ('Injury', 'Property_Damage', 'Tardiness', 'Workmanship', 'Conduct');
EXCEPTION WHEN duplicate_object THEN null; END 65166;
