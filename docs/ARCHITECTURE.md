# RailPilot AI — System Architecture

## Overview
RailPilot AI is engineered with a strict separation between external AI assistants, business orchestration logic, and downstream provider adapters.

```
       +-------------------------------------------------------------+
       |   Zero-Screen Voice Assistant / External AI Clients         |
       +-------------------------------------------------------------+
                                     |
                          [Streamable HTTP / MCP]
                                     v
       +-------------------------------------------------------------+
       |                  RailPilot MCP Server (2.x)                 |
       |  - 24 Typed Tools with Pydantic Input/Output Validation     |
       +-------------------------------------------------------------+
               |                     |                     |
               v                     v                     v
     +-------------------+ +-------------------+ +-------------------+
     |  Provider Router  | |  Booking Engine   | | Financial Ledger  |
     |  - Priority       | |  - Idempotency    | |  - Decimal Math   |
     |  - Fallback       | |  - Read-Back      | |  - FX Reference   |
     |  - Circuit Break  | |  - Simulation Tag | |  - Reconciliation |
     +-------------------+ +-------------------+ +-------------------+
               |
  +------------+------------+---------------+----------------+
  |            |            |               |                |
  v            v            v               v                v
RailCore     Qrail      StayingAPI      Open-Meteo     Frankfurter
(Primary)  (Secondary)  (Hotels)        (Weather)      (Currency v2)
```

## Security & Privacy
1. **Zero Secret Leakage**: API keys (`RAILCORE_API_KEY`, `QRAIL_API_KEY`, `STAYINGAPI_KEY`, `GROQ_API_KEY`) are stored in server environment variables and never sent to frontend clients.
2. **Read-Back Verification**: Every booking state transition writes to the storage layer and immediately reads back the record independently to verify durability before returning.
3. **Simulation Protection**: In accordance with the current integration phase, booking operations are simulated and explicitly tagged with `is_simulated=True` and disclaimer notices.
