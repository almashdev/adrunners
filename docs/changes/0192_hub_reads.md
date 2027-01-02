# 0192 hub_reads: more staff pages in the hub (platform REQ-038)

- The hub can list Distributors, Incidents, Reviews and Tips. Each read runs through the door as the person who asks, so their role decides as on the page here: Tips stays with Finance and Admin.
- Tests: `db/tests/27_hub_bridge.sql` calls every read on the list.

Migration: 0192_hub_reads
Guide: none, no step changed
