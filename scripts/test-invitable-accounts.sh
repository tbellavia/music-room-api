#!/usr/bin/env bash
# Manual end-to-end check of the accounts that can be invited to a playlist.
# Requires curl and jq.
# Run through `make test-e2e`: the API must be in E2E mode to verify the accounts.
#
# Usage: make test-e2e, or ./scripts/test-invitable-accounts.sh [API_URL]

API="${1:-http://localhost:3000/api/v1}"
. "$(dirname "$0")/lib.sh"

UNKNOWN_ID="00000000-0000-0000-0000-000000000000"

# create_playlist TOKEN JSON_BODY -> prints the playlist id
create_playlist() {
  local playlist_id

  request POST /playlists "$1" "$2"
  playlist_id=$(echo "$BODY" | jq -r '.id // empty')
  if [ -z "$playlist_id" ]; then
    echo "Cannot create playlist (HTTP $STATUS): $BODY" >&2
    exit 1
  fi
  echo "$playlist_id"
}

# invite TOKEN PLAYLIST_ID ACCOUNT_ID
invite() {
  request POST "/playlists/$2/invitations" "$1" "{\"accountId\":\"$3\"}"
}

# invitable TOKEN PLAYLIST_ID PREFIX
invitable() {
  request GET "/playlists/$2/invitable-accounts?prefix=$3" "$1"
}

preflight

section "Setup"
# All the usernames start with the same prefix, so that the other accounts of
# the database never match the searches below
PREFIX="i$SUFFIX"
ALICE_ID=$(register "${PREFIX}alice") || exit 1
BOB_ID=$(register "${PREFIX}bob") || exit 1
CAROL_ID=$(register "${PREFIX}carol") || exit 1
DAVE_ID=$(register "${PREFIX}dave") || exit 1
ERIN_ID=$(register "${PREFIX}erin") || exit 1
ALICE=$(login "${PREFIX}alice") || exit 1
BOB=$(login "${PREFIX}bob") || exit 1
CAROL=$(login "${PREFIX}carol") || exit 1
DAVE=$(login "${PREFIX}dave") || exit 1
ERIN=$(login "${PREFIX}erin") || exit 1
request POST /identity/register "" \
  "{\"username\":\"${PREFIX}unverified\",\"email\":\"${PREFIX}unverified@test.com\",\"password\":\"$PASSWORD\"}"

PRIVATE=$(create_playlist "$ALICE" \
  "{\"type\":\"EDITOR\",\"name\":\"Private $SUFFIX\",\"description\":\"\",\"isPrivate\":true}") || exit 1
INVITED_ONLY=$(create_playlist "$ALICE" \
  "{\"type\":\"EDITOR\",\"name\":\"Invited $SUFFIX\",\"description\":\"\",\"license\":\"INVITED_ONLY\"}") || exit 1
OPEN=$(create_playlist "$ALICE" \
  "{\"type\":\"EDITOR\",\"name\":\"Open $SUFFIX\",\"description\":\"\"}") || exit 1

# bob: privileged participant, carol: participant, dave: pending invitation
invite "$ALICE" "$PRIVATE" "$BOB_ID"
request POST "/playlists/invitations/$(echo "$BODY" | jq -r '.invitationId')/accept" "$BOB"
BOB_PARTICIPANT=$(echo "$BODY" | jq -r '.participantId')
request PATCH "/playlists/$PRIVATE/participants/$BOB_PARTICIPANT" "$ALICE" '{"hasPrivilege":true}'
invite "$ALICE" "$PRIVATE" "$CAROL_ID"
request POST "/playlists/invitations/$(echo "$BODY" | jq -r '.invitationId')/accept" "$CAROL"
invite "$ALICE" "$PRIVATE" "$DAVE_ID"
DAVE_INVITATION=$(echo "$BODY" | jq -r '.invitationId')
echo "  private: alice owner, bob privileged, carol participant, dave invited; erin and ${PREFIX}unverified outside"

section "GET /playlists/:playlistId/invitable-accounts"
invitable "$ALICE" "$PRIVATE" "$PREFIX"
expect "owner lists a private playlist → 200" 200
expect_json "dave and erin: not the owner, the participants nor the unverified one" \
  "[.accounts[].id] == [\"$DAVE_ID\", \"$ERIN_ID\"]"
expect_json "dave is marked as invited, erin is not" \
  "any(.accounts[]; .id == \"$DAVE_ID\" and .isInvited == true) and any(.accounts[]; .id == \"$ERIN_ID\" and .isInvited == false)"
expect_json "accounts only have id, username and isInvited" \
  "all(.accounts[]; keys == [\"id\", \"isInvited\", \"username\"])"

invitable "$BOB" "$PRIVATE" "$PREFIX"
expect "privileged participant → 200" 200
expect_json "same list for the privileged participant" "[.accounts[].id] == [\"$DAVE_ID\", \"$ERIN_ID\"]"

invitable "$ALICE" "$PRIVATE" "${PREFIX}ER"
expect_json "the prefix ignores the case" "[.accounts[].id] == [\"$ERIN_ID\"]"

invitable "$ALICE" "$PRIVATE" "${PREFIX}zz"
expect "no match → 200" 200
expect_json "no match → empty list" ".accounts == []"

invite "$ALICE" "$PRIVATE" "$DAVE_ID"
expect "an account marked as invited → 409 INVITATION_ALREADY_EXISTS" 409 INVITATION_ALREADY_EXISTS

invite "$ALICE" "$PRIVATE" "$ERIN_ID"
expect "an account not marked as invited can be invited → 201" 201
invitable "$ALICE" "$PRIVATE" "$PREFIX"
expect_json "erin is now marked as invited" \
  "any(.accounts[]; .id == \"$ERIN_ID\" and .isInvited == true)"

request POST "/playlists/invitations/$DAVE_INVITATION/accept" "$DAVE"
invitable "$ALICE" "$PRIVATE" "$PREFIX"
expect_json "dave is no longer listed once the invitation is accepted" "all(.accounts[]; .id != \"$DAVE_ID\")"

invitable "$ALICE" "$INVITED_ONLY" "$PREFIX"
expect "public INVITED_ONLY playlist → 200" 200
expect_json "everybody but the owner and the unverified one" \
  "[.accounts[].id] | sort == ([\"$BOB_ID\", \"$CAROL_ID\", \"$DAVE_ID\", \"$ERIN_ID\"] | sort)"

section "Errors"
invitable "$ALICE" "$OPEN" "$PREFIX"
expect "public EVERYONE playlist → 409 INVITATION_NOT_NEEDED" 409 INVITATION_NOT_NEEDED

invitable "$CAROL" "$PRIVATE" "$PREFIX"
expect "participant without privilege → 403 INVITATION_FORBIDDEN" 403 INVITATION_FORBIDDEN

# erin was invited above and has not accepted yet
invitable "$ERIN" "$PRIVATE" "$PREFIX"
expect "invited but not a member yet → 403 INVITATION_FORBIDDEN" 403 INVITATION_FORBIDDEN

invitable "$ALICE" "$UNKNOWN_ID" "$PREFIX"
expect "unknown playlist → 404 PLAYLIST_NOT_FOUND" 404 PLAYLIST_NOT_FOUND

invitable "$ALICE" "abc" "$PREFIX"
expect "playlist id not a UUID → 400 PLAYLIST_ID_INVALID" 400 PLAYLIST_ID_INVALID

invitable "$ALICE" "$PRIVATE" "aaaaaaaaaaaaaaaaaaaaa"
expect "prefix of 21 characters → 400 PREFIX_TOO_LONG" 400 PREFIX_TOO_LONG

request GET "/playlists/$PRIVATE/invitable-accounts"
expect "no token → 401 UNAUTHORIZED" 401 UNAUTHORIZED

summary
