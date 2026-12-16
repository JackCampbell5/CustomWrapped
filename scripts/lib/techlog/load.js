// Reads Spotify's "Technical Log Information" export: hundreds of event files, most of them noise.
// Only the event types below are opened, and from each row only the listed fields are kept, so
// your Bluetooth MAC addresses, IP hashes, auth tokens and share links never make it past this file.
// Nearby devices (Bluetooth, Wi-Fi, Spotify Jam) keep an id or token only so the radar can tell them
// apart; scenes.js counts with it and writes out anonymous points, never the id itself.
// Every row also keeps its time and which of your devices logged it.
import fs from 'node:fs';
import path from 'node:path';
import { readJson } from '../load.js';

/** Event type -> { ourName: 'message_field' }. Nothing else is read. */
export const EVENTS = {
  AudioRouteSegmentEnd: { reason: 'message_reason', route: 'message_current_route_name', routeType: 'message_current_route_type', prevRoute: 'message_previous_route_name', prevRouteType: 'message_previous_route_type' },
  RawCoreStream: { uri: 'message_content_uri', ms: 'message_ms_played', downloaded: 'message_content_is_downloaded', media: 'message_media_type' },
  ExternalAccessoryRemoteInteraction: { action: 'message_action', accessory: 'message_accessory_name' },
  SystemVolumeControl: { volume: 'message_volume', routeType: 'message_current_route_type' },
  DaylistGenerated: { title: 'message_playlist_title', terms: 'message_title_terms', daypart: 'message_daypart', stamp: 'message_timestamp', tracks: 'message_tracks' },
  DJNarrationServed: { text: 'message_narration_content', position: 'message_narration_position' },
  DJTrackServed: { uri: 'message_track_uri', decision: 'message_decision_id' },
  MinimumLyricsCharactersSeen: { uri: 'message_track_uri', format: 'message_lyrics_format' },
  CanvasState: { uri: 'message_entity_uri', load: 'message_load_state', audio: 'message_audio_state' },
  ContextPlayerCommandEvent: { command: 'message_command', source: 'message_command_source', position: 'message_command_params_position', relative: 'message_command_params_seek_relative', trackUri: 'message_current_context_track_uri', speed: 'message_current_context_playback_speed' },
  PlaybackSettingsPersistedSetting: { settings: 'message_settings' },
  AddToPlaylist: { items: 'message_item_uris', sourceView: 'message_source_view_uri', playlist: 'message_playlist_uri' },
  AddedToCollection: { set: 'message_set', uri: 'message_item_uri' },
  Download: { wifi: 'message_bytes_from_wifi', cell: 'message_bytes_from_carrier', ethernet: 'message_bytes_from_ethernet', cache: 'message_bytes_from_cache', contentType: 'message_content_type' },
  ReleaseRadarServedRecs: { tracks: 'message_track_uris' },
  OnRepeatContents: { type: 'message_type', tracks: 'message_contents' },
  ShuffleSequenceEvent: { context: 'message_context_uri', trigger: 'message_trigger_command', firstSelected: 'message_is_first_track_selected', sequence: 'message_shuffled_sequence', original: 'message_shuffled_sequence_original_position', length: 'message_play_context_length' },
  SmartShuffleOperationResultAction: { on: 'message_smart_shuffle_state' },
  PushNotificationsReceivedV1: { state: 'message_app_state' },
  PushNotificationInteractionV1: { type: 'message_event_type' },
  AudioSettingsReport: { crossfade: 'message_enable_crossfade', crossfadeMs: 'message_crossfade_time', gapless: 'message_enable_gapless', normalize: 'message_enable_normalization', loudness: 'message_audio_loudness_level', automix: 'message_enable_automix', eq: 'message_enable_equalizer', mono: 'message_enable_mono_downmixer' },
  AudioStreamingSettingsReport: { bitrate: 'message_play_bitrate_wifi' },
  // The discovered device id is only counted (how many different TVs and speakers), never written out.
  ConnectDeviceDiscovered: { id: 'message_discovered_device_id', brand: 'message_discovered_brand_display_name', model: 'message_discovered_model_display_name', type: 'message_discovered_device_type' },
  // Your phone's clock and time zone, plus each nearby Bluetooth device's signal strength and type for
  // the radar. The device id only tells devices apart while building; it is never written out.
  BLEDeviceDiscoverySnapshot: { localTime: 'message_local_time', tz: 'message_timezone', id: 'message_ble_device_id', rssi: 'message_rssi', bleType: 'message_device_type' },
  // Other people's Spotify Jam broadcasts your phone picked up. The token is only counted, never written out.
  JamNearbyBroadcastTokenDetected: { token: 'message_token' },
  PeriodicLocationPermissionsCheck: { status: 'message_permission_status' },
  ConnectionInfo: { reach: 'message_reachability_type' },
};

const FILE = /^(.+?)(?:_\d+)?\.json$/i;

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.isFile() ? [p] : [];
  });
}

/** Keep the listed fields plus time and device; drop the rest. */
function pick(row, fields) {
  const t = Date.parse(row.timestamp_utc ?? '') || Number(row.context_time) || NaN;
  if (!Number.isFinite(t)) return null;
  const out = { t, model: row.context_device_model ?? null, maker: row.context_device_manufacturer ?? null, devType: row.context_device_type ?? null, version: row.context_application_version ?? null };
  for (const [k, src] of Object.entries(fields)) out[k] = row[src] ?? null;
  return out;
}

/**
 * Find technical-log event files anywhere under `rawDir` and read the allowlisted ones.
 * @returns {null | { events: Record<string, any[]>, kinds: number, files: number, errors: string[] }}
 *   null when there are no technical logs at all.
 */
export function loadTechLog(rawDir) {
  const json = walk(rawDir).filter((f) => f.toLowerCase().endsWith('.json'));
  const ours = json.filter((f) => EVENTS[FILE.exec(path.basename(f))?.[1]]);
  if (!ours.length) return null;

  // Every event type in the folders that hold ours (names only; those files aren't opened).
  const dirs = new Set(ours.map((f) => path.dirname(f)));
  const kinds = new Set(json.filter((f) => dirs.has(path.dirname(f))).map((f) => FILE.exec(path.basename(f))?.[1]));

  const events = {};
  const errors = [];
  for (const file of ours.sort()) {
    const name = FILE.exec(path.basename(file))[1];
    try {
      const rows = readJson(file);
      if (!Array.isArray(rows)) continue;
      const list = (events[name] ??= []);
      for (const r of rows) {
        const x = r && typeof r === 'object' ? pick(r, EVENTS[name]) : null;
        if (x) list.push(x);
      }
    } catch (e) {
      errors.push(`${path.relative(rawDir, file)}: ${e.message}`);
    }
  }
  for (const list of Object.values(events)) list.sort((a, b) => a.t - b.t);
  return { events, kinds: kinds.size, files: ours.length, errors };
}
