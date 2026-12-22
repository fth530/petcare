#!/bin/bash
set -e
echo "Running Pre-commit Checks"
npx tsc --noEmit
npx jest --silent
echo "Pre-commit Checks Passed"
