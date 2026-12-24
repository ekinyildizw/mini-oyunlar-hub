'use strict';

const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

/**
 * Supabase `profiles` tablosu için veri erişim katmanı.
 * Beklenen kolonlar: id, username, password_hash, avatar, frame_color, wins, games_played
 */
function createSupabaseProfileStore({ url, serviceRoleKey }) {
  if (!url || !serviceRoleKey) {
    return {
      isConfigured: () => false,
    };
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return {
    isConfigured: () => true,

    async findByUsername(username) {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, password_hash, avatar, frame_color, wins, games_played')
        .ilike('username', username)
        .maybeSingle();

      if (error) throw error;
      return data || null;
    },

    async findById(id) {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, password_hash, avatar, frame_color, wins, games_played')
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      return data || null;
    },

    async createProfile({ username, password_hash, avatar, frame_color }) {
      const { data, error } = await supabase
        .from('profiles')
        .insert({
          username,
          password_hash,
          avatar,
          frame_color,
          wins: 0,
          games_played: 0,
        })
        .select('id, username, password_hash, avatar, frame_color, wins, games_played')
        .single();

      if (error) throw error;
      return data;
    },

    async updateProfile(id, { avatar, frame_color }) {
      const { data, error } = await supabase
        .from('profiles')
        .update({ avatar, frame_color })
        .eq('id', id)
        .select('id, username, password_hash, avatar, frame_color, wins, games_played')
        .single();

      if (error) throw error;
      return data;
    },

    async recordMatchResult(id, { didWin }) {
      const current = await this.findById(id);
      if (!current) return null;

      const nextGamesPlayed = (Number(current.games_played) || 0) + 1;
      const nextWins = (Number(current.wins) || 0) + (didWin ? 1 : 0);

      const { data, error } = await supabase
        .from('profiles')
        .update({
          games_played: nextGamesPlayed,
          wins: nextWins,
        })
        .eq('id', id)
        .select('id, username, avatar, frame_color, wins, games_played')
        .single();

      if (error) throw error;
      return data;
    },
  };
}

/**
 * Otomatik testler için bellek içi mock store (gerçek Supabase şemasıyla birebir aynı arayüz).
 */
function createMemoryProfileStore() {
  const rows = new Map();

  return {
    isConfigured: () => true,

    async findByUsername(username) {
      const lower = username.toLowerCase();
      for (const row of rows.values()) {
        if (row.username.toLowerCase() === lower) {
          return { ...row };
        }
      }
      return null;
    },

    async findById(id) {
      const row = rows.get(id);
      return row ? { ...row } : null;
    },

    async createProfile({ username, password_hash, avatar, frame_color }) {
      const existing = await this.findByUsername(username);
      if (existing) {
        const err = new Error('duplicate key value violates unique constraint');
        err.code = '23505';
        throw err;
      }

      const row = {
        id: crypto.randomUUID(),
        username,
        password_hash,
        avatar,
        frame_color,
        wins: 0,
        games_played: 0,
      };
      rows.set(row.id, row);
      return { ...row };
    },

    async updateProfile(id, { avatar, frame_color }) {
      const row = rows.get(id);
      if (!row) return null;
      row.avatar = avatar;
      row.frame_color = frame_color;
      return { ...row };
    },

    async recordMatchResult(id, { didWin }) {
      const row = rows.get(id);
      if (!row) return null;
      row.games_played += 1;
      if (didWin) row.wins += 1;
      return { ...row };
    },
  };
}

module.exports = {
  createSupabaseProfileStore,
  createMemoryProfileStore,
};
