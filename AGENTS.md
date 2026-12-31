# Project architecture

- Dashboard revenue aggregates use the security-invoker `sales_daily_totals` view, preserving the caller's sales access rules and avoiding totals computed from truncated order lists.
- Keep app data on the existing generated database client; do not add a second client as a substitute for the requested Sunshine connection.