#!/usr/bin/env bash
set -Eeuo pipefail

readonly project_dir="/disk1/aihot"
readonly service_name="aihot.service"
readonly unit_source="$project_dir/deploy/aihot.service"
readonly unit_dir="$HOME/.config/systemd/user"
readonly unit_target="$unit_dir/$service_name"

cd "$project_dir"

usage() {
  printf 'Usage: %s {start|status|stop|printlog|install|uninstall}\n' "$0" >&2
}

wait_for_docker() {
  local attempt
  for attempt in $(seq 1 60); do
    if docker info >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  printf 'Docker did not become ready within 120 seconds.\n' >&2
  return 1
}

service_start() {
  wait_for_docker
  docker compose up -d
}

service_stop() {
  docker compose stop
}

case "${1:-}" in
  start)
    if [[ -f "$unit_target" ]]; then
      if systemctl --user is-active --quiet "$service_name"; then
        service_start
      else
        systemctl --user start "$service_name"
      fi
    else
      service_start
    fi
    ;;
  status)
    docker compose ps
    if [[ -f "$unit_target" ]]; then
      systemctl --user --no-pager --full status "$service_name" || true
    else
      printf '\nBoot service: not installed\n'
    fi
    ;;
  stop)
    if [[ -f "$unit_target" ]]; then
      systemctl --user stop "$service_name"
    else
      service_stop
    fi
    ;;
  printlog)
    docker compose logs --follow --tail 100 api worker web db
    ;;
  install)
    if [[ ! -f "$unit_source" ]]; then
      printf 'Missing service unit: %s\n' "$unit_source" >&2
      exit 1
    fi
    install -d -m 700 "$unit_dir"
    install -m 600 "$unit_source" "$unit_target"
    systemctl --user daemon-reload
    systemctl --user enable --now "$service_name"
    ;;
  uninstall)
    if [[ -f "$unit_target" ]]; then
      systemctl --user disable --now "$service_name"
      rm -- "$unit_target"
      systemctl --user daemon-reload
      systemctl --user reset-failed "$service_name" || true
    else
      service_stop
    fi
    ;;
  _service_start)
    service_start
    ;;
  _service_stop)
    service_stop
    ;;
  *)
    usage
    exit 2
    ;;
esac
