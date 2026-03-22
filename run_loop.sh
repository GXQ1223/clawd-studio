#!/usr/bin/env bash
# ============================================================================
# Clawd Studio — Ralph Wiggum Build Loop v4
# ============================================================================
# Continuously runs Claude Code to build the project task-by-task.
#
# Usage:
#   chmod +x run_loop.sh
#   ./run_loop.sh
#
# Prerequisites:
#   - Claude Code CLI installed (claude command available)
#   - CLAUDE.md, PROMPT.md, and work_queue.json in the same directory
#
# The loop will:
#   1. Check if all tasks are done or blocked → stop
#   2. Run Claude Code with PROMPT.md piped in
#   3. Log output to run_loop.log
#   4. Pause 5 seconds between iterations
#   5. Stop after 3 consecutive failures
# ============================================================================

set -euo pipefail

# --- Configuration ---
MAX_CONSECUTIVE_FAILURES=3
PAUSE_SECONDS=5
LOG_FILE="run_loop.log"
QUEUE_FILE="work_queue.json"
PROMPT_FILE="PROMPT.md"

# --- Colors ---
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color
BOLD='\033[1m'

# --- State ---
consecutive_failures=0
iteration=0
start_time=$(date +%s)

# --- Functions ---

log() {
    local msg="[$(date '+%Y-%m-%d %H:%M:%S')] $1"
    echo -e "$msg" | tee -a "$LOG_FILE"
}

print_banner() {
    echo -e "${MAGENTA}"
    echo "╔══════════════════════════════════════════════════════════════╗"
    echo "║                                                            ║"
    echo "║   🐾  Clawd Studio — Ralph Wiggum Build Loop v4  🐾       ║"
    echo "║                                                            ║"
    echo "║   Chat-first · Voice-first · Swipe-everything              ║"
    echo "║                                                            ║"
    echo "╚══════════════════════════════════════════════════════════════╝"
    echo -e "${NC}"
}

print_progress() {
    if ! command -v python3 &> /dev/null; then
        return
    fi

    local stats
    stats=$(python3 -c "
import json, sys
try:
    with open('$QUEUE_FILE') as f:
        q = json.load(f)
    tasks = q['tasks']
    total = len(tasks)
    done = sum(1 for t in tasks if t['status'] == 'done')
    pending = sum(1 for t in tasks if t['status'] == 'pending')
    blocked = sum(1 for t in tasks if t['status'] == 'blocked')
    in_progress = sum(1 for t in tasks if t['status'] == 'in_progress')
    pct = int(done / total * 100) if total > 0 else 0

    # Find next task
    done_ids = {t['id'] for t in tasks if t['status'] == 'done'}
    next_task = None
    for t in tasks:
        if t['status'] == 'pending':
            deps = set(t.get('dependencies', []))
            if deps.issubset(done_ids):
                next_task = t
                break

    # Phase summary
    phases = q.get('phases', {})
    phase_counts = {}
    for t in tasks:
        p = str(t['phase'])
        if p not in phase_counts:
            phase_counts[p] = {'done': 0, 'total': 0, 'name': phases.get(p, f'Phase {p}')}
        phase_counts[p]['total'] += 1
        if t['status'] == 'done':
            phase_counts[p]['done'] += 1

    bar_width = 40
    filled = int(bar_width * done / total) if total > 0 else 0
    bar = '█' * filled + '░' * (bar_width - filled)

    print(f'{done}|{pending}|{blocked}|{in_progress}|{total}|{pct}|{bar}')
    if next_task:
        print(f\"{next_task['id']}|{next_task['title']}\")
    else:
        print('NONE|No unblocked tasks')

    # Print phase summary
    for p in sorted(phase_counts.keys(), key=lambda x: int(x)):
        pc = phase_counts[p]
        status = '✅' if pc['done'] == pc['total'] else '🔨' if pc['done'] > 0 else '⏳'
        print(f\"PHASE|{p}|{pc['name']}|{pc['done']}/{pc['total']}|{status}\")
except Exception as e:
    print(f'ERROR|{e}')
" 2>/dev/null)

    if [[ "$stats" == ERROR* ]]; then
        return
    fi

    local line1 line2
    line1=$(echo "$stats" | head -1)
    line2=$(echo "$stats" | sed -n '2p')

    IFS='|' read -r done pending blocked in_progress total pct bar <<< "$line1"
    IFS='|' read -r next_id next_title <<< "$line2"

    echo ""
    echo -e "${BOLD}${CYAN}═══ Progress ═══${NC}"
    echo -e "  ${GREEN}Done: $done${NC}  ${YELLOW}Pending: $pending${NC}  ${RED}Blocked: $blocked${NC}  ${BLUE}In Progress: $in_progress${NC}  Total: $total"
    echo -e "  [${GREEN}${bar}${NC}] ${BOLD}${pct}%${NC}"

    # Print phase summary
    echo "$stats" | grep "^PHASE|" | while IFS='|' read -r _ phase_num phase_name phase_progress phase_status; do
        echo -e "  ${phase_status} Phase ${phase_num}: ${phase_name} (${phase_progress})"
    done

    if [[ "$next_id" != "NONE" ]]; then
        echo ""
        echo -e "  ${CYAN}Next task:${NC} ${BOLD}$next_id${NC} — $next_title"
    fi
    echo -e "${CYAN}════════════════${NC}"
    echo ""
}

check_all_done() {
    if ! command -v python3 &> /dev/null; then
        return 1
    fi

    python3 -c "
import json, sys
with open('$QUEUE_FILE') as f:
    q = json.load(f)
tasks = q['tasks']
pending = [t for t in tasks if t['status'] == 'pending']
in_progress = [t for t in tasks if t['status'] == 'in_progress']
if not pending and not in_progress:
    sys.exit(0)  # All done or blocked
sys.exit(1)
" 2>/dev/null
}

check_prereqs() {
    if ! command -v claude &> /dev/null; then
        echo -e "${RED}Error: 'claude' command not found. Install Claude Code CLI first.${NC}"
        exit 1
    fi

    if [[ ! -f "$PROMPT_FILE" ]]; then
        echo -e "${RED}Error: $PROMPT_FILE not found in current directory.${NC}"
        exit 1
    fi

    if [[ ! -f "$QUEUE_FILE" ]]; then
        echo -e "${RED}Error: $QUEUE_FILE not found in current directory.${NC}"
        exit 1
    fi

    if [[ ! -f "CLAUDE.md" ]]; then
        echo -e "${RED}Error: CLAUDE.md not found in current directory.${NC}"
        exit 1
    fi
}

# --- Main Loop ---

print_banner
check_prereqs

log "${GREEN}Starting Clawd Studio build loop v4${NC}"
log "Log file: $LOG_FILE"
log "Max consecutive failures: $MAX_CONSECUTIVE_FAILURES"
echo ""

while true; do
    iteration=$((iteration + 1))

    # Check if all tasks are done or blocked
    if check_all_done; then
        echo ""
        echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════════════════════╗${NC}"
        echo -e "${GREEN}${BOLD}║  All tasks are done or blocked. Build loop complete!     ║${NC}"
        echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════════════════════╝${NC}"
        log "All tasks done or blocked. Exiting."
        print_progress
        elapsed=$(( $(date +%s) - start_time ))
        log "Total time: $((elapsed / 3600))h $((elapsed % 3600 / 60))m $((elapsed % 60))s"
        exit 0
    fi

    # Print progress
    print_progress

    log "${BLUE}═══ Iteration $iteration ═══${NC}"

    # Run Claude Code
    log "Running Claude Code..."
    set +e
    cat "$PROMPT_FILE" | claude --dangerously-skip-permissions 2>&1 | tee -a "$LOG_FILE"
    exit_code=${PIPESTATUS[1]}
    set -e

    if [[ $exit_code -eq 0 ]]; then
        consecutive_failures=0
        log "${GREEN}Iteration $iteration completed successfully.${NC}"
    else
        consecutive_failures=$((consecutive_failures + 1))
        log "${RED}Iteration $iteration failed (exit code: $exit_code). Consecutive failures: $consecutive_failures/$MAX_CONSECUTIVE_FAILURES${NC}"

        if [[ $consecutive_failures -ge $MAX_CONSECUTIVE_FAILURES ]]; then
            echo ""
            echo -e "${RED}${BOLD}╔══════════════════════════════════════════════════════════╗${NC}"
            echo -e "${RED}${BOLD}║  $MAX_CONSECUTIVE_FAILURES consecutive failures. Stopping build loop.       ║${NC}"
            echo -e "${RED}${BOLD}╚══════════════════════════════════════════════════════════╝${NC}"
            log "Max consecutive failures reached. Exiting."
            print_progress
            exit 1
        fi
    fi

    # Pause between iterations
    log "Pausing ${PAUSE_SECONDS}s before next iteration..."
    sleep "$PAUSE_SECONDS"
done
