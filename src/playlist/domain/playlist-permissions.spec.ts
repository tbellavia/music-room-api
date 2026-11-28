import { playlistInfos } from './playlist-test-infos';
import { CreatePlaylistInfos, Playlist } from './playlist.entity';
import { JoinMethod } from './join-method.enum';
import { PlaylistType } from './playlist-type.enum';
import { Participant } from './participant.entity';
import { Track } from './track.entity';
import { PlaylistLicense } from './playlist-license.enum';
import {
  acceptsInvitations,
  canActOnTracks,
  canDeleteTrack,
  canInvite,
  canManageParticipants,
  canRead,
  isMember,
  throwIfCannotActOnTracks,
  throwIfCannotDeleteTrack,
  throwIfParticipantCannotOperate,
} from './playlist-permissions';
import { PlaylistEnded } from './errors/playlist-ended.error';
import { PlaylistNotStarted } from './errors/playlist-not-started.error';
import { OutsidePlaylistZone } from './errors/outside-playlist-zone.error';
import { NotPlaylistMember } from './errors/not-playlist-member.error';
import { TrackActionForbidden } from './errors/track-action-forbidden.error';
import { TrackDeleteForbidden } from './errors/track-delete-forbidden.error';

// One degree of latitude is ~111 195 meters
const ONE_METER_IN_LATITUDE_DEGREES = 1 / 111_195;

const PLAYLIST_LATITUDE = 48.8966;
const PLAYLIST_LONGITUDE = 2.3184;

const ON_SITE_POSITION = {
  latitude: PLAYLIST_LATITUDE + 400 * ONE_METER_IN_LATITUDE_DEGREES,
  longitude: PLAYLIST_LONGITUDE,
  address: '96 boulevard Bessières, Paris',
};
const FAR_POSITION = {
  latitude: PLAYLIST_LATITUDE + 600 * ONE_METER_IN_LATITUDE_DEGREES,
  longitude: PLAYLIST_LONGITUDE,
  address: '96 boulevard Bessières, Paris',
};

const defaultInfos: CreatePlaylistInfos = {
  id: 'playlist-id',
  type: PlaylistType.VOTE,
  ownerId: 'owner-id',
  name: 'Soirée',
  description: '',
  latitude: PLAYLIST_LATITUDE,
  longitude: PLAYLIST_LONGITUDE,
  address: '96 boulevard Bessières, Paris',
};

// A track added by someone else than the participant used in the tests
function buildTrack(addedBy: string = 'author-id') {
  return Track.create({
    id: 'track-id',
    playlistId: 'playlist-id',
    music: {
      videoId: 'FGBhQbmPwH8',
      name: 'One More Time',
      artist: 'Daft Punk',
      thumbnail: null,
      duration: 321,
    },
    addedBy,
    addedAt: new Date('2026-06-15T20:00:00Z'),
  });
}

function buildPlaylist(overrides: Partial<CreatePlaylistInfos> = {}) {
  return Playlist.create(playlistInfos(defaultInfos, overrides));
}

function buildParticipant(
  hasPrivilege: boolean,
  joinedVia: JoinMethod = JoinMethod.JOIN,
) {
  return new Participant(
    'participant-id',
    'playlist-id',
    'participant-account-id',
    hasPrivilege,
    joinedVia,
  );
}

describe('playlist permissions', () => {
  const playlist = buildPlaylist();

  describe('isMember', () => {
    it('is true for the owner', () => {
      expect(isMember(playlist, 'owner-id', null)).toBe(true);
    });

    it('is true for a participant', () => {
      const participant = buildParticipant(false);

      expect(isMember(playlist, 'participant-account-id', participant)).toBe(
        true,
      );
    });

    it('is false for someone else', () => {
      expect(isMember(playlist, 'stranger-id', null)).toBe(false);
    });
  });

  describe('acceptsInvitations', () => {
    it('accepts invitations to a private playlist', () => {
      const privatePlaylist = buildPlaylist({ isPrivate: true });

      expect(acceptsInvitations(privatePlaylist)).toBe(true);
    });

    it('accepts invitations to a public playlist with the INVITED_ONLY license', () => {
      const invitedOnlyPlaylist = buildPlaylist({
        isPrivate: false,
        license: PlaylistLicense.INVITED_ONLY,
      });

      expect(acceptsInvitations(invitedOnlyPlaylist)).toBe(true);
    });

    it('refuses invitations to a public playlist with the EVERYONE license', () => {
      const openPlaylist = buildPlaylist({
        isPrivate: false,
        license: PlaylistLicense.EVERYONE,
      });

      expect(acceptsInvitations(openPlaylist)).toBe(false);
    });

    it('applies the same rule to an EDITOR playlist', () => {
      const openEditor = buildPlaylist({
        type: PlaylistType.EDITOR,
        isPrivate: false,
        license: PlaylistLicense.EVERYONE,
      });
      const privateEditor = buildPlaylist({
        type: PlaylistType.EDITOR,
        isPrivate: true,
      });

      expect(acceptsInvitations(openEditor)).toBe(false);
      expect(acceptsInvitations(privateEditor)).toBe(true);
    });
  });

  describe('canInvite', () => {
    it('lets the owner invite', () => {
      expect(canInvite(playlist, 'owner-id', null)).toBe(true);
    });

    it('lets a privileged participant invite', () => {
      const participant = buildParticipant(true);

      expect(canInvite(playlist, 'participant-account-id', participant)).toBe(
        true,
      );
    });

    it('does not let a regular participant invite', () => {
      const participant = buildParticipant(false);

      expect(canInvite(playlist, 'participant-account-id', participant)).toBe(
        false,
      );
    });

    it('does not let a non member invite', () => {
      expect(canInvite(playlist, 'stranger-id', null)).toBe(false);
    });
  });

  describe('canManageParticipants', () => {
    it('is reserved to the owner', () => {
      expect(canManageParticipants(playlist, 'owner-id')).toBe(true);
      expect(canManageParticipants(playlist, 'participant-account-id')).toBe(
        false,
      );
    });
  });

  describe('throwIfParticipantCannotOperate', () => {
    const now = new Date('2026-06-15T20:00:00Z');

    it('accepts a running playlist with a position on site', () => {
      const runningPlaylist = buildPlaylist({
        beginAt: new Date('2026-06-15T18:00:00Z'),
        endAt: new Date('2026-06-16T02:00:00Z'),
      });

      const check = () =>
        throwIfParticipantCannotOperate(runningPlaylist, ON_SITE_POSITION, now);

      expect(check).not.toThrow();
    });

    it('accepts a playlist without period', () => {
      const check = () =>
        throwIfParticipantCannotOperate(playlist, ON_SITE_POSITION, now);

      expect(check).not.toThrow();
    });

    it('rejects a playlist that has not started yet', () => {
      const futurePlaylist = buildPlaylist({
        beginAt: new Date('2026-06-15T22:00:00Z'),
      });

      const check = () =>
        throwIfParticipantCannotOperate(futurePlaylist, ON_SITE_POSITION, now);

      expect(check).toThrow(PlaylistNotStarted);
    });

    it('rejects a playlist that has ended', () => {
      const endedPlaylist = buildPlaylist({
        endAt: new Date('2026-06-15T19:00:00Z'),
      });

      const check = () =>
        throwIfParticipantCannotOperate(endedPlaylist, ON_SITE_POSITION, now);

      expect(check).toThrow(PlaylistEnded);
    });

    it('rejects a position outside the zone', () => {
      const check = () =>
        throwIfParticipantCannotOperate(playlist, FAR_POSITION, now);

      expect(check).toThrow(OutsidePlaylistZone);
    });

    it('rejects a missing position', () => {
      const check = () => throwIfParticipantCannotOperate(playlist, null, now);

      expect(check).toThrow(OutsidePlaylistZone);
    });
  });

  describe('canRead', () => {
    it('lets anyone read a public playlist', () => {
      expect(canRead(playlist, 'stranger-id', null)).toBe(true);
    });

    it('lets only members read a private playlist', () => {
      const privatePlaylist = buildPlaylist({ isPrivate: true });
      const participant = buildParticipant(false);

      expect(canRead(privatePlaylist, 'owner-id', null)).toBe(true);
      expect(
        canRead(privatePlaylist, 'participant-account-id', participant),
      ).toBe(true);
      expect(canRead(privatePlaylist, 'stranger-id', null)).toBe(false);
    });
  });

  describe('canActOnTracks', () => {
    const invitedOnlyPlaylist = buildPlaylist({
      license: PlaylistLicense.INVITED_ONLY,
    });

    it('lets every member act with the EVERYONE license', () => {
      const joinedParticipant = buildParticipant(false, JoinMethod.JOIN);

      expect(
        canActOnTracks(playlist, 'participant-account-id', joinedParticipant),
      ).toBe(true);
    });

    it('lets only invited participants act with the INVITED_ONLY license', () => {
      const joinedParticipant = buildParticipant(false, JoinMethod.JOIN);
      const invitedParticipant = buildParticipant(false, JoinMethod.INVITATION);

      expect(
        canActOnTracks(
          invitedOnlyPlaylist,
          'participant-account-id',
          joinedParticipant,
        ),
      ).toBe(false);
      expect(
        canActOnTracks(
          invitedOnlyPlaylist,
          'participant-account-id',
          invitedParticipant,
        ),
      ).toBe(true);
    });

    it('always lets the owner act', () => {
      expect(canActOnTracks(invitedOnlyPlaylist, 'owner-id', null)).toBe(true);
    });

    it('never lets a non member act', () => {
      expect(canActOnTracks(playlist, 'stranger-id', null)).toBe(false);
    });
  });

  describe('canDeleteTrack', () => {
    const editorPlaylist = buildPlaylist({ type: PlaylistType.EDITOR });

    it('lets the owner and privileged participants delete', () => {
      const privilegedParticipant = buildParticipant(true);
      const track = buildTrack();

      expect(canDeleteTrack(playlist, 'owner-id', null, track)).toBe(true);
      expect(
        canDeleteTrack(
          playlist,
          'participant-account-id',
          privilegedParticipant,
          track,
        ),
      ).toBe(true);
    });

    it('does not let a regular participant delete', () => {
      const regularParticipant = buildParticipant(false);
      const track = buildTrack();

      expect(
        canDeleteTrack(
          playlist,
          'participant-account-id',
          regularParticipant,
          track,
        ),
      ).toBe(false);
    });

    it('lets the author delete their track in an EDITOR playlist', () => {
      const regularParticipant = buildParticipant(false);
      const ownTrack = buildTrack('participant-account-id');

      expect(
        canDeleteTrack(
          editorPlaylist,
          'participant-account-id',
          regularParticipant,
          ownTrack,
        ),
      ).toBe(true);
    });

    it('does not let the author delete their track in a VOTE playlist', () => {
      const regularParticipant = buildParticipant(false);
      const ownTrack = buildTrack('participant-account-id');

      expect(
        canDeleteTrack(
          playlist,
          'participant-account-id',
          regularParticipant,
          ownTrack,
        ),
      ).toBe(false);
    });
  });

  describe('throwIfCannotActOnTracks', () => {
    const now = new Date('2026-06-15T20:00:00Z');

    it('rejects a non member', () => {
      const check = () =>
        throwIfCannotActOnTracks(
          playlist,
          'stranger-id',
          null,
          ON_SITE_POSITION,
          now,
        );

      expect(check).toThrow(NotPlaylistMember);
    });

    it('rejects a member the license excludes', () => {
      const invitedOnlyPlaylist = buildPlaylist({
        license: PlaylistLicense.INVITED_ONLY,
      });
      const joinedParticipant = buildParticipant(false, JoinMethod.JOIN);

      const check = () =>
        throwIfCannotActOnTracks(
          invitedOnlyPlaylist,
          'participant-account-id',
          joinedParticipant,
          ON_SITE_POSITION,
          now,
        );

      expect(check).toThrow(TrackActionForbidden);
    });

    it('requires a participant to be on site', () => {
      const participant = buildParticipant(false);

      const check = () =>
        throwIfCannotActOnTracks(
          playlist,
          'participant-account-id',
          participant,
          FAR_POSITION,
          now,
        );

      expect(check).toThrow(OutsidePlaylistZone);
    });

    it('lets the owner act from anywhere, even before the start', () => {
      const futurePlaylist = buildPlaylist({
        beginAt: new Date('2026-06-16T20:00:00Z'),
      });

      const check = () =>
        throwIfCannotActOnTracks(futurePlaylist, 'owner-id', null, null, now);

      expect(check).not.toThrow();
    });

    it('does not let the owner act once the playlist has ended', () => {
      const endedPlaylist = buildPlaylist({
        endAt: new Date('2026-06-15T19:00:00Z'),
      });

      const check = () =>
        throwIfCannotActOnTracks(endedPlaylist, 'owner-id', null, null, now);

      expect(check).toThrow(PlaylistEnded);
    });
  });

  describe('throwIfCannotDeleteTrack', () => {
    const now = new Date('2026-06-15T20:00:00Z');
    const track = buildTrack();

    it('rejects a regular participant', () => {
      const regularParticipant = buildParticipant(false);

      const check = () =>
        throwIfCannotDeleteTrack(
          playlist,
          'participant-account-id',
          regularParticipant,
          track,
          ON_SITE_POSITION,
          now,
        );

      expect(check).toThrow(TrackDeleteForbidden);
    });

    it('requires a privileged participant of a VOTE playlist to be on site', () => {
      const privilegedParticipant = buildParticipant(true);

      const check = () =>
        throwIfCannotDeleteTrack(
          playlist,
          'participant-account-id',
          privilegedParticipant,
          track,
          null,
          now,
        );

      expect(check).toThrow(OutsidePlaylistZone);
    });

    it('lets a privileged participant on site delete', () => {
      const privilegedParticipant = buildParticipant(true);

      const check = () =>
        throwIfCannotDeleteTrack(
          playlist,
          'participant-account-id',
          privilegedParticipant,
          track,
          ON_SITE_POSITION,
          now,
        );

      expect(check).not.toThrow();
    });

    it('lets the author of an EDITOR track delete it remotely', () => {
      const editorPlaylist = buildPlaylist({ type: PlaylistType.EDITOR });
      const regularParticipant = buildParticipant(false);
      const ownTrack = buildTrack('participant-account-id');

      const check = () =>
        throwIfCannotDeleteTrack(
          editorPlaylist,
          'participant-account-id',
          regularParticipant,
          ownTrack,
          null,
          now,
        );

      expect(check).not.toThrow();
    });
  });

  describe('in an EDITOR playlist', () => {
    const now = new Date('2026-06-15T20:00:00Z');

    it('lets a participant act remotely, even before the start', () => {
      const futureEditorPlaylist = buildPlaylist({
        type: PlaylistType.EDITOR,
        beginAt: new Date('2026-06-16T20:00:00Z'),
      });
      const participant = buildParticipant(false);

      const check = () =>
        throwIfCannotActOnTracks(
          futureEditorPlaylist,
          'participant-account-id',
          participant,
          null,
          now,
        );

      expect(check).not.toThrow();
    });

    it('does not let a participant act once the playlist has ended', () => {
      const endedEditorPlaylist = buildPlaylist({
        type: PlaylistType.EDITOR,
        endAt: new Date('2026-06-15T19:00:00Z'),
      });
      const participant = buildParticipant(false);

      const check = () =>
        throwIfCannotActOnTracks(
          endedEditorPlaylist,
          'participant-account-id',
          participant,
          null,
          now,
        );

      expect(check).toThrow(PlaylistEnded);
    });

    it('still applies the INVITED_ONLY license', () => {
      const invitedOnlyEditorPlaylist = buildPlaylist({
        type: PlaylistType.EDITOR,
        license: PlaylistLicense.INVITED_ONLY,
      });
      const joinedParticipant = buildParticipant(false, JoinMethod.JOIN);

      const check = () =>
        throwIfCannotActOnTracks(
          invitedOnlyEditorPlaylist,
          'participant-account-id',
          joinedParticipant,
          null,
          now,
        );

      expect(check).toThrow(TrackActionForbidden);
    });
  });
});
