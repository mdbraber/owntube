#!/bin/sh
# The gateway's entrypoint: set up address rotation, then drop to the node
# user (the container no longer fixes USER, so the route can be added when
# the platform allows it; without rotation this only changes nothing).
set -e
if [ "$(id -u)" = "0" ]; then
  if [ -n "$GATEWAY_EGRESS_ROTATE_PREFIX" ]; then
    # Bindability for every address of the rotation prefix inside this
    # container's netns; the host routes the prefix back in (see
    # docs/SELF-HOSTING.md, Network). Needs CAP_NET_ADMIN.
    if ip route replace local "$GATEWAY_EGRESS_ROTATE_PREFIX" dev lo; then
      echo "gateway: local route for $GATEWAY_EGRESS_ROTATE_PREFIX"
    else
      echo "gateway: could not add the local route for $GATEWAY_EGRESS_ROTATE_PREFIX (needs CAP_NET_ADMIN); rotated address binds will fail" >&2
    fi
  fi
  exec setpriv --reuid=node --regid=node --init-groups node src/main.ts
fi
exec node src/main.ts
