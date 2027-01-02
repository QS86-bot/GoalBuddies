export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      ai_jobs: {
        Row: {
          cost_cents: number | null
          created_at: string
          error: string | null
          finished_at: string | null
          goal_id: string | null
          id: string
          input: NonNullable<Json>
          input_hash: string
          input_tokens: number | null
          kind: string
          model: string | null
          output: Json | null
          output_tokens: number | null
          status: string
          user_id: string | null
        }
        Insert: {
          cost_cents?: number | null
          created_at?: string
          error?: string | null
          finished_at?: string | null
          goal_id?: string | null
          id?: string
          input: NonNullable<Json>
          input_hash: string
          input_tokens?: number | null
          kind: string
          model?: string | null
          output?: Json | null
          output_tokens?: number | null
          status?: string
          user_id?: string | null
        }
        Update: {
          cost_cents?: number | null
          created_at?: string
          error?: string | null
          finished_at?: string | null
          goal_id?: string | null
          id?: string
          input?: NonNullable<Json>
          input_hash?: string
          input_tokens?: number | null
          kind?: string
          model?: string | null
          output?: Json | null
          output_tokens?: number | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_jobs_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_jobs_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_jobs_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_jobs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_jobs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      approval_withdrawals: {
        Row: {
          approval_id: string
          approver_id: string | null
          completion_id: string
          created_at: string
          id: string
        }
        Insert: {
          approval_id: string
          approver_id?: string | null
          completion_id: string
          created_at?: string
          id?: string
        }
        Update: {
          approval_id?: string
          approver_id?: string | null
          completion_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approval_withdrawals_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: true
            referencedRelation: "completion_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_withdrawals_approver_id_fkey"
            columns: ["approver_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_withdrawals_approver_id_fkey"
            columns: ["approver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_withdrawals_completion_id_fkey"
            columns: ["completion_id"]
            isOneToOne: false
            referencedRelation: "completions"
            referencedColumns: ["id"]
          },
        ]
      }
      badges: {
        Row: {
          badge: string
          earned_at: string
          user_id: string
        }
        Insert: {
          badge: string
          earned_at?: string
          user_id: string
        }
        Update: {
          badge?: string
          earned_at?: string
          user_id?: string
        }
        Relationships: []
      }
      breathers: {
        Row: {
          announced_at: string
          ends_cycle: string
          goal_id: string
          id: string
          starts_cycle: string
          user_id: string
        }
        Insert: {
          announced_at?: string
          ends_cycle: string
          goal_id: string
          id?: string
          starts_cycle: string
          user_id: string
        }
        Update: {
          announced_at?: string
          ends_cycle?: string
          goal_id?: string
          id?: string
          starts_cycle?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "breathers_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breathers_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breathers_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breathers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breathers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chain_links: {
        Row: {
          created_at: string
          earned_cycle_start: string | null
          group_id: string
          group_period_start: string
          id: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          earned_cycle_start?: string | null
          group_id: string
          group_period_start: string
          id?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          earned_cycle_start?: string | null
          group_id?: string
          group_period_start?: string
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chain_links_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chain_links_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chain_links_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          actor_id: string | null
          attachment_name: string | null
          attachment_url: string | null
          body: string | null
          created_at: string
          group_id: string
          id: string
          payload: Json | null
          sender_id: string | null
          subject_id: string | null
          system_event: string | null
          type: string
        }
        Insert: {
          actor_id?: string | null
          attachment_name?: string | null
          attachment_url?: string | null
          body?: string | null
          created_at?: string
          group_id: string
          id?: string
          payload?: Json | null
          sender_id?: string | null
          subject_id?: string | null
          system_event?: string | null
          type?: string
        }
        Update: {
          actor_id?: string | null
          attachment_name?: string | null
          attachment_url?: string | null
          body?: string | null
          created_at?: string
          group_id?: string
          id?: string
          payload?: Json | null
          sender_id?: string | null
          subject_id?: string | null
          system_event?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      commitment_events: {
        Row: {
          actor_id: string | null
          commitment_id: string
          created_at: string
          event_type: string
          id: string
          payload: Json | null
          seq: number
        }
        Insert: {
          actor_id?: string | null
          commitment_id: string
          created_at?: string
          event_type: string
          id?: string
          payload?: Json | null
          seq?: never
        }
        Update: {
          actor_id?: string | null
          commitment_id?: string
          created_at?: string
          event_type?: string
          id?: string
          payload?: Json | null
          seq?: never
        }
        Relationships: [
          {
            foreignKeyName: "commitment_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitment_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitment_events_commitment_id_fkey"
            columns: ["commitment_id"]
            isOneToOne: false
            referencedRelation: "commitments"
            referencedColumns: ["id"]
          },
        ]
      }
      commitments: {
        Row: {
          beneficiary_group_id: string | null
          beneficiary_user_id: string | null
          body: string
          confirmed_at: string
          created_at: string
          goal_id: string
          id: string
          image_url: string | null
          periode_einde: string | null
          periode_start: string | null
          status: string
          type: string
          tz: string
        }
        Insert: {
          beneficiary_group_id?: string | null
          beneficiary_user_id?: string | null
          body: string
          confirmed_at: string
          created_at?: string
          goal_id: string
          id?: string
          image_url?: string | null
          periode_einde?: string | null
          periode_start?: string | null
          status?: string
          type: string
          tz: string
        }
        Update: {
          beneficiary_group_id?: string | null
          beneficiary_user_id?: string | null
          body?: string
          confirmed_at?: string
          created_at?: string
          goal_id?: string
          id?: string
          image_url?: string | null
          periode_einde?: string | null
          periode_start?: string | null
          status?: string
          type?: string
          tz?: string
        }
        Relationships: [
          {
            foreignKeyName: "commitments_beneficiary_group_id_fkey"
            columns: ["beneficiary_group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitments_beneficiary_user_id_fkey"
            columns: ["beneficiary_user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitments_beneficiary_user_id_fkey"
            columns: ["beneficiary_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitments_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitments_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitments_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
        ]
      }
      completion_applause: {
        Row: {
          completion_id: string
          created_at: string
          giver_id: string
          group_id: string
          id: string
          receiver_id: string
          soort: string
        }
        Insert: {
          completion_id: string
          created_at?: string
          giver_id: string
          group_id: string
          id?: string
          receiver_id: string
          soort: string
        }
        Update: {
          completion_id?: string
          created_at?: string
          giver_id?: string
          group_id?: string
          id?: string
          receiver_id?: string
          soort?: string
        }
        Relationships: [
          {
            foreignKeyName: "completion_applause_completion_id_fkey"
            columns: ["completion_id"]
            isOneToOne: false
            referencedRelation: "completions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_applause_giver_id_fkey"
            columns: ["giver_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_applause_giver_id_fkey"
            columns: ["giver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_applause_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_applause_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_applause_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      completion_approval_rules: {
        Row: {
          approvals_required: number
          bron: string
          completion_id: string
          created_at: string
          group_id: string
        }
        Insert: {
          approvals_required: number
          bron?: string
          completion_id: string
          created_at?: string
          group_id: string
        }
        Update: {
          approvals_required?: number
          bron?: string
          completion_id?: string
          created_at?: string
          group_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "completion_approval_rules_completion_id_fkey"
            columns: ["completion_id"]
            isOneToOne: false
            referencedRelation: "completions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_approval_rules_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      completion_approvals: {
        Row: {
          approver_id: string | null
          comment: string | null
          completion_id: string
          created_at: string
          group_id: string
          id: string
          status: string
          subject_id: string
        }
        Insert: {
          approver_id?: string | null
          comment?: string | null
          completion_id: string
          created_at?: string
          group_id: string
          id?: string
          status: string
          subject_id: string
        }
        Update: {
          approver_id?: string | null
          comment?: string | null
          completion_id?: string
          created_at?: string
          group_id?: string
          id?: string
          status?: string
          subject_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "completion_approvals_approver_id_fkey"
            columns: ["approver_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_approvals_approver_id_fkey"
            columns: ["approver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_approvals_completion_id_fkey"
            columns: ["completion_id"]
            isOneToOne: false
            referencedRelation: "completions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_approvals_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_approvals_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_approvals_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_approvals_subject_is_eigenaar"
            columns: ["completion_id", "subject_id"]
            isOneToOne: false
            referencedRelation: "completions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      completions: {
        Row: {
          achieved_level: string
          attachment_url: string | null
          cycle_start_date: string
          id: string
          note: string | null
          submitted_at: string
          superseded_by: string | null
          user_id: string
          weekly_goal_id: string
          zelf_bevestigd: boolean
        }
        Insert: {
          achieved_level: string
          attachment_url?: string | null
          cycle_start_date: string
          id?: string
          note?: string | null
          submitted_at?: string
          superseded_by?: string | null
          user_id: string
          weekly_goal_id: string
          zelf_bevestigd?: boolean
        }
        Update: {
          achieved_level?: string
          attachment_url?: string | null
          cycle_start_date?: string
          id?: string
          note?: string | null
          submitted_at?: string
          superseded_by?: string | null
          user_id?: string
          weekly_goal_id?: string
          zelf_bevestigd?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "completions_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "completions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completions_weekly_goal_id_fkey"
            columns: ["weekly_goal_id"]
            isOneToOne: false
            referencedRelation: "weekly_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      dagtellers: {
        Row: {
          aantal: number
          domein: string
          sleutel: string
          soort: string
          venster_start: string
        }
        Insert: {
          aantal?: number
          domein: string
          sleutel: string
          soort: string
          venster_start?: string
        }
        Update: {
          aantal?: number
          domein?: string
          sleutel?: string
          soort?: string
          venster_start?: string
        }
        Relationships: []
      }
      dagzet_voorkeur: {
        Row: {
          gekozen_op: string
          group_id: string | null
          user_id: string
        }
        Insert: {
          gekozen_op?: string
          group_id?: string | null
          user_id: string
        }
        Update: {
          gekozen_op?: string
          group_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dagzet_voorkeur_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dagzet_voorkeur_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dagzet_voorkeur_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_moves: {
        Row: {
          body: string
          created_at: string
          group_id: string | null
          id: string
          local_date: string
          user_id: string
          visibility: string
          weekly_goal_id: string | null
        }
        Insert: {
          body: string
          created_at?: string
          group_id?: string | null
          id?: string
          local_date: string
          user_id: string
          visibility?: string
          weekly_goal_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          group_id?: string | null
          id?: string
          local_date?: string
          user_id?: string
          visibility?: string
          weekly_goal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_moves_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_moves_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_moves_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_moves_weekly_goal_id_fkey"
            columns: ["weekly_goal_id"]
            isOneToOne: false
            referencedRelation: "weekly_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      day_checkins: {
        Row: {
          created_at: string
          id: string
          local_date: string
          weekly_goal_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          local_date: string
          weekly_goal_id: string
        }
        Update: {
          created_at?: string
          id?: string
          local_date?: string
          weekly_goal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_checkins_weekly_goal_id_fkey"
            columns: ["weekly_goal_id"]
            isOneToOne: false
            referencedRelation: "weekly_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      deadline_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          goal_id: string
          group_id: string
          id: string
          new_date: string
          old_date: string
          reason: string
          requester_id: string
          status: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          goal_id: string
          group_id: string
          id?: string
          new_date: string
          old_date: string
          reason: string
          requester_id: string
          status?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          goal_id?: string
          group_id?: string
          id?: string
          new_date?: string
          old_date?: string
          reason?: string
          requester_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "deadline_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadline_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadline_requests_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadline_requests_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadline_requests_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadline_requests_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadline_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadline_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      doel_deelbevestiging: {
        Row: {
          bevestigd_op: string
          goal_id: string
          group_id: string
          user_id: string
          zichtbaarheid: string
        }
        Insert: {
          bevestigd_op?: string
          goal_id: string
          group_id: string
          user_id: string
          zichtbaarheid: string
        }
        Update: {
          bevestigd_op?: string
          goal_id?: string
          group_id?: string
          user_id?: string
          zichtbaarheid?: string
        }
        Relationships: [
          {
            foreignKeyName: "doel_deelbevestiging_hoort_bij_koppeling"
            columns: ["goal_id", "group_id"]
            isOneToOne: true
            referencedRelation: "goal_group_links"
            referencedColumns: ["goal_id", "group_id"]
          },
          {
            foreignKeyName: "doel_deelbevestiging_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doel_deelbevestiging_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      doel_gevoeligheid: {
        Row: {
          aangemaakt_op: string
          antwoord: string
          gevoelig: boolean | null
          goal_id: string
          user_id: string
        }
        Insert: {
          aangemaakt_op?: string
          antwoord: string
          gevoelig?: never
          goal_id: string
          user_id?: string
        }
        Update: {
          aangemaakt_op?: string
          antwoord?: string
          gevoelig?: never
          goal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "doel_gevoeligheid_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: true
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doel_gevoeligheid_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: true
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doel_gevoeligheid_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: true
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doel_gevoeligheid_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doel_gevoeligheid_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      doel_strafvraag: {
        Row: {
          commitment_id: string
          gehouden_op: string | null
          gevraagd_op: string
          user_id: string
        }
        Insert: {
          commitment_id: string
          gehouden_op?: string | null
          gevraagd_op?: string
          user_id: string
        }
        Update: {
          commitment_id?: string
          gehouden_op?: string | null
          gevraagd_op?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "doel_strafvraag_commitment_id_fkey"
            columns: ["commitment_id"]
            isOneToOne: true
            referencedRelation: "commitments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doel_strafvraag_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doel_strafvraag_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          created_at: string
          id: string
          indiener_id: string
          tekst: string
        }
        Insert: {
          created_at?: string
          id?: string
          indiener_id: string
          tekst: string
        }
        Update: {
          created_at?: string
          id?: string
          indiener_id?: string
          tekst?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_indiener_id_fkey"
            columns: ["indiener_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_indiener_id_fkey"
            columns: ["indiener_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gebruikersvoorkeuren: {
        Row: {
          bijgewerkt_op: string
          dichtheid: string
          emoji: boolean
          kleurvariant: string
          stijl: string
          user_id: string
          weergave: string
        }
        Insert: {
          bijgewerkt_op?: string
          dichtheid?: string
          emoji?: boolean
          kleurvariant?: string
          stijl?: string
          user_id: string
          weergave?: string
        }
        Update: {
          bijgewerkt_op?: string
          dichtheid?: string
          emoji?: boolean
          kleurvariant?: string
          stijl?: string
          user_id?: string
          weergave?: string
        }
        Relationships: [
          {
            foreignKeyName: "gebruikersvoorkeuren_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gebruikersvoorkeuren_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_events: {
        Row: {
          actor_id: string
          approved_by_id: string | null
          created_at: string
          event_type: string
          goal_id: string
          id: string
          new_value: Json | null
          old_value: Json | null
        }
        Insert: {
          actor_id: string
          approved_by_id?: string | null
          created_at?: string
          event_type: string
          goal_id: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
        }
        Update: {
          actor_id?: string
          approved_by_id?: string | null
          created_at?: string
          event_type?: string
          goal_id?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "goal_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_events_approved_by_id_fkey"
            columns: ["approved_by_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_events_approved_by_id_fkey"
            columns: ["approved_by_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_events_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_events_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_events_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_group_links: {
        Row: {
          goal_id: string
          group_id: string
          linked_at: string
        }
        Insert: {
          goal_id: string
          group_id: string
          linked_at?: string
        }
        Update: {
          goal_id?: string
          group_id?: string
          linked_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_group_links_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_group_links_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_group_links_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_group_links_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_interviews: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          goal_id: string
          id: string
        }
        Insert: {
          answers: NonNullable<Json>
          created_at?: string
          goal_id: string
          id?: string
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          goal_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_interviews_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_interviews_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_interviews_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_match_queue: {
        Row: {
          created_at: string
          decided_at: string | null
          expires_at: string
          goal_id: string
          group_id: string | null
          id: string
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          expires_at: string
          goal_id: string
          group_id?: string | null
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          expires_at?: string
          goal_id?: string
          group_id?: string | null
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_match_queue_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_match_queue_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_match_queue_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_match_queue_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_match_queue_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_match_queue_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_risk: {
        Row: {
          computed_at: string
          goal_id: string
          reason: Json | null
          status: string
        }
        Insert: {
          computed_at?: string
          goal_id: string
          reason?: Json | null
          status?: string
        }
        Update: {
          computed_at?: string
          goal_id?: string
          reason?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_risk_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: true
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_risk_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: true
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_risk_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: true
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          available_hours_per_week: number | null
          beoordelaar_weggehaald_op: string | null
          category: string
          created_at: string
          description: string | null
          id: string
          identity_statement: string | null
          losgekoppeld_op: string | null
          owner_id: string
          ritme: string
          status: string
          target_date: string
          title: string
          updated_at: string
        }
        Insert: {
          available_hours_per_week?: number | null
          beoordelaar_weggehaald_op?: string | null
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          identity_statement?: string | null
          losgekoppeld_op?: string | null
          owner_id: string
          ritme?: string
          status?: string
          target_date: string
          title: string
          updated_at?: string
        }
        Update: {
          available_hours_per_week?: number | null
          beoordelaar_weggehaald_op?: string | null
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          identity_statement?: string | null
          losgekoppeld_op?: string | null
          owner_id?: string
          ritme?: string
          status?: string
          target_date?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goedkeuring_ontkoppelingen: {
        Row: {
          dag: string
          goal_id: string
          group_id: string
          id: string
          ontkoppeld_op: string
        }
        Insert: {
          dag: string
          goal_id: string
          group_id: string
          id?: string
          ontkoppeld_op?: string
        }
        Update: {
          dag?: string
          goal_id?: string
          group_id?: string
          id?: string
          ontkoppeld_op?: string
        }
        Relationships: [
          {
            foreignKeyName: "goedkeuring_ontkoppelingen_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goedkeuring_ontkoppelingen_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goedkeuring_ontkoppelingen_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
        ]
      }
      groep_demping: {
        Row: {
          gedempt_op: string
          group_id: string
          user_id: string
        }
        Insert: {
          gedempt_op?: string
          group_id: string
          user_id: string
        }
        Update: {
          gedempt_op?: string
          group_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "groep_demping_lid_van_groep"
            columns: ["group_id", "user_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["group_id", "user_id"]
          },
        ]
      }
      groep_toestemming: {
        Row: {
          antwoord: string
          beantwoord_op: string
          group_id: string
          tekstversie: number
          user_id: string
        }
        Insert: {
          antwoord: string
          beantwoord_op?: string
          group_id: string
          tekstversie: number
          user_id: string
        }
        Update: {
          antwoord?: string
          beantwoord_op?: string
          group_id?: string
          tekstversie?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "groep_toestemming_lid_van_groep"
            columns: ["group_id", "user_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["group_id", "user_id"]
          },
        ]
      }
      groep_toestemming_events: {
        Row: {
          created_at: string
          group_id: string
          herkomst: string | null
          id: string
          soort: string
          tekstversie: number
          user_id: string
        }
        Insert: {
          created_at?: string
          group_id: string
          herkomst?: string | null
          id?: string
          soort: string
          tekstversie: number
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          herkomst?: string | null
          id?: string
          soort?: string
          tekstversie?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "groep_toestemming_events_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groep_toestemming_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groep_toestemming_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groepsuitnodigingen: {
        Row: {
          created_at: string
          group_id: string
          id: string
          ontvanger_id: string
          status: string
          uitnodiger_id: string
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          ontvanger_id: string
          status?: string
          uitnodiger_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          ontvanger_id?: string
          status?: string
          uitnodiger_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "groepsuitnodigingen_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groepsuitnodigingen_ontvanger_id_fkey"
            columns: ["ontvanger_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groepsuitnodigingen_ontvanger_id_fkey"
            columns: ["ontvanger_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groepsuitnodigingen_uitnodiger_id_fkey"
            columns: ["uitnodiger_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groepsuitnodigingen_uitnodiger_id_fkey"
            columns: ["uitnodiger_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_challenges: {
        Row: {
          created_at: string
          ends_on: string
          group_id: string
          id: string
          regels: string | null
          result_at: string | null
          result_weken: number | null
          started_by: string | null
          starts_on: string
        }
        Insert: {
          created_at?: string
          ends_on: string
          group_id: string
          id?: string
          regels?: string | null
          result_at?: string | null
          result_weken?: number | null
          started_by?: string | null
          starts_on: string
        }
        Update: {
          created_at?: string
          ends_on?: string
          group_id?: string
          id?: string
          regels?: string | null
          result_at?: string | null
          result_weken?: number | null
          started_by?: string | null
          starts_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_challenges_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_challenges_started_by_fkey"
            columns: ["started_by"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_challenges_started_by_fkey"
            columns: ["started_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_events: {
        Row: {
          actor_id: string | null
          created_at: string
          event_type: string
          group_id: string
          id: string
          new_value: Json | null
          old_value: Json | null
          subject_id: string | null
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          event_type: string
          group_id: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          subject_id?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          event_type?: string
          group_id?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_events_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_events_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_events_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_join_requests: {
        Row: {
          bericht: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          group_id: string
          id: string
          status: string
          user_id: string
        }
        Insert: {
          bericht?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          group_id: string
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          bericht?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          group_id?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_join_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_join_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_join_requests_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_join_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_join_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          group_id: string
          joined_at: string
          role: string
          status: string
          user_id: string
        }
        Insert: {
          group_id: string
          joined_at?: string
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          approval_quorum: number | null
          approval_rule: string
          automatisch: boolean
          categorie: string | null
          created_at: string
          created_by: string | null
          evidence_policy: string
          goedkeuring_verplicht: boolean
          huddle_day: number
          icon: string | null
          id: string
          invite_code: string
          invite_revoked: boolean
          klassement_aan: boolean
          klassement_vanaf_ja: boolean
          last_activity_at: string
          name: string
          omschrijving: string | null
          ontdekbaar: boolean
          ooit_vindbaar: boolean
          organization_id: string | null
          ruim_standaard: boolean
          season_cadence: string
          status: string
          tz: string
          voertaal: string | null
          zichtbaarheid: string
        }
        Insert: {
          approval_quorum?: number | null
          approval_rule?: string
          automatisch?: boolean
          categorie?: string | null
          created_at?: string
          created_by?: string | null
          evidence_policy?: string
          goedkeuring_verplicht?: boolean
          huddle_day?: number
          icon?: string | null
          id?: string
          invite_code: string
          invite_revoked?: boolean
          klassement_aan?: boolean
          klassement_vanaf_ja?: boolean
          last_activity_at?: string
          name: string
          omschrijving?: string | null
          ontdekbaar?: boolean
          ooit_vindbaar?: boolean
          organization_id?: string | null
          ruim_standaard?: boolean
          season_cadence?: string
          status?: string
          tz?: string
          voertaal?: string | null
          zichtbaarheid?: string
        }
        Update: {
          approval_quorum?: number | null
          approval_rule?: string
          automatisch?: boolean
          categorie?: string | null
          created_at?: string
          created_by?: string | null
          evidence_policy?: string
          goedkeuring_verplicht?: boolean
          huddle_day?: number
          icon?: string | null
          id?: string
          invite_code?: string
          invite_revoked?: boolean
          klassement_aan?: boolean
          klassement_vanaf_ja?: boolean
          last_activity_at?: string
          name?: string
          omschrijving?: string | null
          ontdekbaar?: boolean
          ooit_vindbaar?: boolean
          organization_id?: string | null
          ruim_standaard?: boolean
          season_cadence?: string
          status?: string
          tz?: string
          voertaal?: string | null
          zichtbaarheid?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hero_appearances: {
        Row: {
          hero_key: string
          id: string
          shown_at: string
          trigger: string
          user_id: string
        }
        Insert: {
          hero_key: string
          id?: string
          shown_at?: string
          trigger: string
          user_id: string
        }
        Update: {
          hero_key?: string
          id?: string
          shown_at?: string
          trigger?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hero_appearances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hero_appearances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hero_profiles: {
        Row: {
          chosen_at: string
          hero_key: string
          source: string
          user_id: string
        }
        Insert: {
          chosen_at?: string
          hero_key: string
          source?: string
          user_id: string
        }
        Update: {
          chosen_at?: string
          hero_key?: string
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hero_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hero_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_events: {
        Row: {
          created_at: string
          group_id: string | null
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          group_id?: string | null
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invite_events_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invite_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invite_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_preview_limits: {
        Row: {
          aantal: number
          group_id: string
          venster_start: string
        }
        Insert: {
          aantal?: number
          group_id: string
          venster_start?: string
        }
        Update: {
          aantal?: number
          group_id?: string
          venster_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "invite_preview_limits_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: true
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      klassement_uitnodiging_weg: {
        Row: {
          group_id: string
          user_id: string
          weggeklikt_op: string
        }
        Insert: {
          group_id: string
          user_id: string
          weggeklikt_op?: string
        }
        Update: {
          group_id?: string
          user_id?: string
          weggeklikt_op?: string
        }
        Relationships: [
          {
            foreignKeyName: "klassement_uitnodiging_weg_lid_van_groep"
            columns: ["group_id", "user_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["group_id", "user_id"]
          },
        ]
      }
      milestone_announcements: {
        Row: {
          group_id: string
          milestone_id: string
        }
        Insert: {
          group_id: string
          milestone_id: string
        }
        Update: {
          group_id?: string
          milestone_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestone_announcements_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestone_announcements_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      milestone_tips: {
        Row: {
          body: string
          created_at: string
          locale: string
          milestone_id: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          locale: string
          milestone_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          locale?: string
          milestone_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestone_tips_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: true
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestone_tips_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestone_tips_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      milestones: {
        Row: {
          ai_generated: boolean
          completed_at: string | null
          created_at: string
          description: string | null
          goal_id: string
          id: string
          order_index: number
          status: string
          target_date: string | null
          title: string
        }
        Insert: {
          ai_generated?: boolean
          completed_at?: string | null
          created_at?: string
          description?: string | null
          goal_id: string
          id?: string
          order_index: number
          status?: string
          target_date?: string | null
          title: string
        }
        Update: {
          ai_generated?: boolean
          completed_at?: string | null
          created_at?: string
          description?: string | null
          goal_id?: string
          id?: string
          order_index?: number
          status?: string
          target_date?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestones_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestones_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestones_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications_sent: {
        Row: {
          id: string
          kind: string
          local_date: string
          ref_id: string | null
          ref_type: string | null
          sent_at: string
          user_id: string
        }
        Insert: {
          id?: string
          kind: string
          local_date: string
          ref_id?: string | null
          ref_type?: string | null
          sent_at?: string
          user_id: string
        }
        Update: {
          id?: string
          kind?: string
          local_date?: string
          ref_id?: string | null
          ref_type?: string | null
          sent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_sent_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_sent_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organisatie_aanmakers: {
        Row: {
          reden: string
          toegevoegd_op: string
          user_id: string
        }
        Insert: {
          reden: string
          toegevoegd_op?: string
          user_id: string
        }
        Update: {
          reden?: string
          toegevoegd_op?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organisatie_aanmakers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organisatie_aanmakers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          joined_at: string
          organization_id: string
          role: string
          status: string
          user_id: string
        }
        Insert: {
          joined_at?: string
          organization_id: string
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          joined_at?: string
          organization_id?: string
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_role_events: {
        Row: {
          actor_id: string | null
          created_at: string
          event_type: string
          id: string
          organization_id: string
          subject_id: string | null
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          organization_id: string
          subject_id?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          organization_id?: string
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_role_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_role_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_role_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_role_events_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_role_events_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          invite_code: string
          invite_revoked: boolean
          name: string
          status: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          invite_code?: string
          invite_revoked?: boolean
          name: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          invite_code?: string
          invite_revoked?: boolean
          name?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      points_ledger: {
        Row: {
          created_at: string
          cycle_start_date: string | null
          delta: number
          goal_id: string | null
          group_id: string | null
          id: string
          reason: string
          ref_id: string | null
          ref_type: string | null
          ronde: number
          seizoen: string | null
          user_id: string
          zelf_bevestigd: boolean
          zonder_beoordelaar: boolean
        }
        Insert: {
          created_at?: string
          cycle_start_date?: string | null
          delta: number
          goal_id?: string | null
          group_id?: string | null
          id?: string
          reason: string
          ref_id?: string | null
          ref_type?: string | null
          ronde?: number
          seizoen?: string | null
          user_id: string
          zelf_bevestigd?: boolean
          zonder_beoordelaar?: boolean
        }
        Update: {
          created_at?: string
          cycle_start_date?: string | null
          delta?: number
          goal_id?: string | null
          group_id?: string | null
          id?: string
          reason?: string
          ref_id?: string | null
          ref_type?: string | null
          ronde?: number
          seizoen?: string | null
          user_id?: string
          zelf_bevestigd?: boolean
          zonder_beoordelaar?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "points_ledger_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "points_ledger_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "points_ledger_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "points_ledger_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "points_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "points_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      por_uit: {
        Row: {
          sinds: string
          user_id: string
        }
        Insert: {
          sinds?: string
          user_id: string
        }
        Update: {
          sinds?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "por_uit_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "por_uit_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      porren: {
        Row: {
          antwoord: string | null
          beantwoord_op: string | null
          created_at: string
          gever_datum: string
          gever_id: string
          gezien_op: string | null
          group_id: string
          id: string
          ontvanger_datum: string
          ontvanger_id: string
        }
        Insert: {
          antwoord?: string | null
          beantwoord_op?: string | null
          created_at?: string
          gever_datum: string
          gever_id: string
          gezien_op?: string | null
          group_id: string
          id?: string
          ontvanger_datum: string
          ontvanger_id: string
        }
        Update: {
          antwoord?: string | null
          beantwoord_op?: string | null
          created_at?: string
          gever_datum?: string
          gever_id?: string
          gezien_op?: string | null
          group_id?: string
          id?: string
          ontvanger_datum?: string
          ontvanger_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "porren_gever_id_fkey"
            columns: ["gever_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "porren_gever_id_fkey"
            columns: ["gever_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "porren_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "porren_ontvanger_id_fkey"
            columns: ["ontvanger_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "porren_ontvanger_id_fkey"
            columns: ["ontvanger_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      proefplannen: {
        Row: {
          dagen: number
          doel: string
          drukte: string
          ervaring: string
          id: string
          sleutel_hash: string
          user_id: string | null
          verloopt_op: string
        }
        Insert: {
          dagen: number
          doel: string
          drukte: string
          ervaring: string
          id?: string
          sleutel_hash: string
          user_id?: string | null
          verloopt_op: string
        }
        Update: {
          dagen?: number
          doel?: string
          drukte?: string
          ervaring?: string
          id?: string
          sleutel_hash?: string
          user_id?: string | null
          verloopt_op?: string
        }
        Relationships: [
          {
            foreignKeyName: "proefplannen_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proefplannen_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          feeling: string | null
          feeling_own: string | null
          focus_areas: string[]
          id: string
          locale: string | null
          meldingsrust: string
          minutes_per_day: number | null
          notify_approval_received: boolean
          notify_approval_request: boolean
          notify_commitment_witness: boolean
          notify_cycle_summary: boolean
          notify_group_digest: boolean
          notify_por: boolean
          onboarded_at: string | null
          platform_beheerder: boolean
          quiet_from: number | null
          quiet_to: number | null
          reminder_enabled: boolean
          reminder_time: string | null
          reminder_tone: string
          share_moves_by_default: boolean
          tz: string
          updated_at: string
          vindbaar: boolean
          wants_own_goal: boolean
          week_start_day: number
          what_breaks_it: string[]
          when_i_do_it: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          feeling?: string | null
          feeling_own?: string | null
          focus_areas?: string[]
          id: string
          locale?: string | null
          meldingsrust?: string
          minutes_per_day?: number | null
          notify_approval_received?: boolean
          notify_approval_request?: boolean
          notify_commitment_witness?: boolean
          notify_cycle_summary?: boolean
          notify_group_digest?: boolean
          notify_por?: boolean
          onboarded_at?: string | null
          platform_beheerder?: boolean
          quiet_from?: number | null
          quiet_to?: number | null
          reminder_enabled?: boolean
          reminder_time?: string | null
          reminder_tone?: string
          share_moves_by_default?: boolean
          tz?: string
          updated_at?: string
          vindbaar?: boolean
          wants_own_goal?: boolean
          week_start_day?: number
          what_breaks_it?: string[]
          when_i_do_it?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          feeling?: string | null
          feeling_own?: string | null
          focus_areas?: string[]
          id?: string
          locale?: string | null
          meldingsrust?: string
          minutes_per_day?: number | null
          notify_approval_received?: boolean
          notify_approval_request?: boolean
          notify_commitment_witness?: boolean
          notify_cycle_summary?: boolean
          notify_group_digest?: boolean
          notify_por?: boolean
          onboarded_at?: string | null
          platform_beheerder?: boolean
          quiet_from?: number | null
          quiet_to?: number | null
          reminder_enabled?: boolean
          reminder_time?: string | null
          reminder_tone?: string
          share_moves_by_default?: boolean
          tz?: string
          updated_at?: string
          vindbaar?: boolean
          wants_own_goal?: boolean
          week_start_day?: number
          what_breaks_it?: string[]
          when_i_do_it?: string | null
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          auth: string | null
          created_at: string
          id: string
          last_seen_at: string
          p256dh: string | null
          platform: string
          token: string
          user_id: string
        }
        Insert: {
          auth?: string | null
          created_at?: string
          id?: string
          last_seen_at?: string
          p256dh?: string | null
          platform: string
          token: string
          user_id: string
        }
        Update: {
          auth?: string | null
          created_at?: string
          id?: string
          last_seen_at?: string
          p256dh?: string | null
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          afgehandeld_door: string | null
          afgehandeld_op: string | null
          approval_id: string | null
          bericht_kopie: string | null
          created_at: string
          group_id: string
          id: string
          message_id: string | null
          reden: string
          reporter_id: string
          soort: string
          status: string
          subject_id: string
          toelichting: string | null
        }
        Insert: {
          afgehandeld_door?: string | null
          afgehandeld_op?: string | null
          approval_id?: string | null
          bericht_kopie?: string | null
          created_at?: string
          group_id: string
          id?: string
          message_id?: string | null
          reden: string
          reporter_id: string
          soort?: string
          status?: string
          subject_id: string
          toelichting?: string | null
        }
        Update: {
          afgehandeld_door?: string | null
          afgehandeld_op?: string | null
          approval_id?: string | null
          bericht_kopie?: string | null
          created_at?: string
          group_id?: string
          id?: string
          message_id?: string | null
          reden?: string
          reporter_id?: string
          soort?: string
          status?: string
          subject_id?: string
          toelichting?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_afgehandeld_door_fkey"
            columns: ["afgehandeld_door"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_afgehandeld_door_fkey"
            columns: ["afgehandeld_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: false
            referencedRelation: "completion_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      season_recaps: {
        Row: {
          created_at: string
          group_id: string
          mijlpalen: number
          schakels: number
          season_end: string
          season_start: string
          weken: number
        }
        Insert: {
          created_at?: string
          group_id: string
          mijlpalen: number
          schakels: number
          season_end: string
          season_start: string
          weken: number
        }
        Update: {
          created_at?: string
          group_id?: string
          mijlpalen?: number
          schakels?: number
          season_end?: string
          season_start?: string
          weken?: number
        }
        Relationships: [
          {
            foreignKeyName: "season_recaps_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      team_goal_shares: {
        Row: {
          created_at: string
          goal_id: string
          team_goal_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          goal_id: string
          team_goal_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          goal_id?: string
          team_goal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_goal_shares_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: true
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goal_shares_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: true
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goal_shares_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: true
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goal_shares_team_goal_id_fkey"
            columns: ["team_goal_id"]
            isOneToOne: false
            referencedRelation: "team_goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goal_shares_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goal_shares_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_goals: {
        Row: {
          afronding_gevraagd_door: string | null
          afronding_gevraagd_op: string | null
          afronding_goedgekeurd_door: string | null
          afronding_goedgekeurd_op: string | null
          created_at: string
          created_by: string | null
          description: string | null
          group_id: string
          id: string
          organization_id: string
          status: string
          target_date: string
          title: string
        }
        Insert: {
          afronding_gevraagd_door?: string | null
          afronding_gevraagd_op?: string | null
          afronding_goedgekeurd_door?: string | null
          afronding_goedgekeurd_op?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          group_id: string
          id?: string
          organization_id: string
          status?: string
          target_date: string
          title: string
        }
        Update: {
          afronding_gevraagd_door?: string | null
          afronding_gevraagd_op?: string | null
          afronding_goedgekeurd_door?: string | null
          afronding_goedgekeurd_op?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          group_id?: string
          id?: string
          organization_id?: string
          status?: string
          target_date?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_goals_afronding_gevraagd_door_fkey"
            columns: ["afronding_gevraagd_door"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goals_afronding_gevraagd_door_fkey"
            columns: ["afronding_gevraagd_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goals_afronding_goedgekeurd_door_fkey"
            columns: ["afronding_goedgekeurd_door"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goals_afronding_goedgekeurd_door_fkey"
            columns: ["afronding_goedgekeurd_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goals_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      team_progress_events: {
        Row: {
          created_at: string
          id: string
          milestone_id: string | null
          team_goal_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          milestone_id?: string | null
          team_goal_id: string
        }
        Update: {
          created_at?: string
          id?: string
          milestone_id?: string | null
          team_goal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_progress_events_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_progress_events_team_goal_id_fkey"
            columns: ["team_goal_id"]
            isOneToOne: false
            referencedRelation: "team_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      todo_details: {
        Row: {
          afhandeldatum: string | null
          created_at: string
          foto_id: string | null
          geprikt_op: string | null
          speld_x: number | null
          speld_y: number | null
          todo_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          afhandeldatum?: string | null
          created_at?: string
          foto_id?: string | null
          geprikt_op?: string | null
          speld_x?: number | null
          speld_y?: number | null
          todo_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          afhandeldatum?: string | null
          created_at?: string
          foto_id?: string | null
          geprikt_op?: string | null
          speld_x?: number | null
          speld_y?: number | null
          todo_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "todo_details_op_eigen_foto"
            columns: ["foto_id", "user_id"]
            isOneToOne: false
            referencedRelation: "todo_fotos"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "todo_details_van_de_eigenaar"
            columns: ["todo_id", "user_id"]
            isOneToOne: true
            referencedRelation: "todo_items"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      todo_fotos: {
        Row: {
          created_at: string
          id: string
          pad: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          pad: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          pad?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "todo_fotos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todo_fotos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      todo_items: {
        Row: {
          body: string
          created_at: string
          done_at: string | null
          id: string
          order_index: number
          shared_group_id: string | null
          updated_at: string
          user_id: string
          visibility: string
        }
        Insert: {
          body: string
          created_at?: string
          done_at?: string | null
          id?: string
          order_index?: number
          shared_group_id?: string | null
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          body?: string
          created_at?: string
          done_at?: string | null
          id?: string
          order_index?: number
          shared_group_id?: string | null
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "todo_items_shared_group_id_fkey"
            columns: ["shared_group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todo_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todo_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      todo_omschrijvingen: {
        Row: {
          gedeeld_met: string | null
          tekst: string
          todo_id: string
          user_id: string
        }
        Insert: {
          gedeeld_met?: string | null
          tekst: string
          todo_id: string
          user_id: string
        }
        Update: {
          gedeeld_met?: string | null
          tekst?: string
          todo_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "todo_omschrijvingen_gedeeld_met_fkey"
            columns: ["gedeeld_met"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todo_omschrijvingen_van_de_eigenaar"
            columns: ["todo_id", "user_id"]
            isOneToOne: true
            referencedRelation: "todo_items"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_streaks: {
        Row: {
          best_streak: number
          current_streak: number
          goal_id: string
          last_cycle_start: string | null
          total_points: number
          updated_at: string
          user_id: string
        }
        Insert: {
          best_streak?: number
          current_streak?: number
          goal_id: string
          last_cycle_start?: string | null
          total_points?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          best_streak?: number
          current_streak?: number
          goal_id?: string
          last_cycle_start?: string | null
          total_points?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_streaks_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_streaks_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_streaks_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_streaks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_streaks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      uurjob_aanroepen: {
        Row: {
          aangevraagd_op: string
          beantwoord_op: string | null
          fout: string | null
          geslaagd: boolean | null
          herkansing: boolean
          id: number
          job: string
          request_id: number
          status_code: number | null
        }
        Insert: {
          aangevraagd_op?: string
          beantwoord_op?: string | null
          fout?: string | null
          geslaagd?: boolean | null
          herkansing?: boolean
          id?: never
          job: string
          request_id: number
          status_code?: number | null
        }
        Update: {
          aangevraagd_op?: string
          beantwoord_op?: string | null
          fout?: string | null
          geslaagd?: boolean | null
          herkansing?: boolean
          id?: never
          job?: string
          request_id?: number
          status_code?: number | null
        }
        Relationships: []
      }
      uurjob_slot: {
        Row: {
          bezet_tot: string
          job: string
          venster_af: string | null
          venster_lopend: string | null
        }
        Insert: {
          bezet_tot: string
          job: string
          venster_af?: string | null
          venster_lopend?: string | null
        }
        Update: {
          bezet_tot?: string
          job?: string
          venster_af?: string | null
          venster_lopend?: string | null
        }
        Relationships: []
      }
      week_delingen: {
        Row: {
          completion_id: string
          gedeeld_op: string
          goal_id: string
          group_id: string
          soort: string
          user_id: string
          zichtbaar_vanaf: string | null
        }
        Insert: {
          completion_id: string
          gedeeld_op?: string
          goal_id: string
          group_id: string
          soort: string
          user_id: string
          zichtbaar_vanaf?: string | null
        }
        Update: {
          completion_id?: string
          gedeeld_op?: string
          goal_id?: string
          group_id?: string
          soort?: string
          user_id?: string
          zichtbaar_vanaf?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "week_delingen_eigen_voltooiing"
            columns: ["completion_id", "user_id"]
            isOneToOne: false
            referencedRelation: "completions"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "week_delingen_gekoppeld_doel"
            columns: ["goal_id", "group_id"]
            isOneToOne: false
            referencedRelation: "goal_group_links"
            referencedColumns: ["goal_id", "group_id"]
          },
          {
            foreignKeyName: "week_delingen_lid_van_groep"
            columns: ["group_id", "user_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["group_id", "user_id"]
          },
        ]
      }
      week_pass_events: {
        Row: {
          created_at: string
          cycle_start_date: string
          event: string
          goal_id: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          cycle_start_date: string
          event: string
          goal_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          cycle_start_date?: string
          event?: string
          goal_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "week_pass_events_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "week_pass_events_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "week_pass_events_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "week_pass_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "week_pass_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      week_review_replies: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          week_review_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          week_review_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          week_review_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "week_review_replies_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "week_review_replies_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "week_review_replies_week_review_id_fkey"
            columns: ["week_review_id"]
            isOneToOne: false
            referencedRelation: "week_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      week_reviews: {
        Row: {
          blocked_text: string | null
          created_at: string
          did_text: string | null
          group_id: string
          group_period_start: string
          id: string
          next_text: string | null
          user_id: string | null
        }
        Insert: {
          blocked_text?: string | null
          created_at?: string
          did_text?: string | null
          group_id: string
          group_period_start: string
          id?: string
          next_text?: string | null
          user_id?: string | null
        }
        Update: {
          blocked_text?: string | null
          created_at?: string
          did_text?: string | null
          group_id?: string
          group_period_start?: string
          id?: string
          next_text?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "week_reviews_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "week_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "week_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_goals: {
        Row: {
          ai_generated: boolean
          beoordeelbaar: boolean
          ceiling_days: number | null
          ceiling_text: string | null
          created_at: string
          cycle_start_date: string
          floor_days: number | null
          floor_text: string | null
          goal_id: string
          goedkeuring_vereist: boolean
          id: string
          milestone_id: string | null
          points_ceiling: number
          points_floor: number
          points_miss: number
          status: string
          title: string
        }
        Insert: {
          ai_generated?: boolean
          beoordeelbaar?: boolean
          ceiling_days?: number | null
          ceiling_text?: string | null
          created_at?: string
          cycle_start_date: string
          floor_days?: number | null
          floor_text?: string | null
          goal_id: string
          goedkeuring_vereist?: boolean
          id?: string
          milestone_id?: string | null
          points_ceiling?: number
          points_floor?: number
          points_miss?: number
          status?: string
          title: string
        }
        Update: {
          ai_generated?: boolean
          beoordeelbaar?: boolean
          ceiling_days?: number | null
          ceiling_text?: string | null
          created_at?: string
          cycle_start_date?: string
          floor_days?: number | null
          floor_text?: string | null
          goal_id?: string
          goedkeuring_vereist?: boolean
          id?: string
          milestone_id?: string | null
          points_ceiling?: number
          points_floor?: number
          points_miss?: number
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_goals_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_goals_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_goals_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_goals_milestone_id_fkey"
            columns: ["goal_id", "milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["goal_id", "id"]
          },
        ]
      }
      weekly_plan_steps: {
        Row: {
          activated_cycle: string | null
          ai_generated: boolean
          ceiling_days: number | null
          ceiling_text: string | null
          created_at: string
          floor_days: number | null
          floor_text: string | null
          goal_id: string
          id: string
          milestone_id: string | null
          order_index: number
          title: string
          weekly_goal_id: string | null
        }
        Insert: {
          activated_cycle?: string | null
          ai_generated?: boolean
          ceiling_days?: number | null
          ceiling_text?: string | null
          created_at?: string
          floor_days?: number | null
          floor_text?: string | null
          goal_id: string
          id?: string
          milestone_id?: string | null
          order_index: number
          title: string
          weekly_goal_id?: string | null
        }
        Update: {
          activated_cycle?: string | null
          ai_generated?: boolean
          ceiling_days?: number | null
          ceiling_text?: string | null
          created_at?: string
          floor_days?: number | null
          floor_text?: string | null
          goal_id?: string
          id?: string
          milestone_id?: string | null
          order_index?: number
          title?: string
          weekly_goal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "weekly_plan_steps_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_plan_steps_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_plan_steps_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_plan_steps_milestone_id_fkey"
            columns: ["goal_id", "milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["goal_id", "id"]
          },
          {
            foreignKeyName: "weekly_plan_steps_weekly_goal_id_fkey"
            columns: ["weekly_goal_id"]
            isOneToOne: false
            referencedRelation: "weekly_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      weekpas_vensters: {
        Row: {
          created_at: string
          cycle_start_date: string
          goal_id: string
          herberekend_op: string | null
          user_id: string
          venster_tot: string
        }
        Insert: {
          created_at?: string
          cycle_start_date: string
          goal_id: string
          herberekend_op?: string | null
          user_id: string
          venster_tot: string
        }
        Update: {
          created_at?: string
          cycle_start_date?: string
          goal_id?: string
          herberekend_op?: string | null
          user_id?: string
          venster_tot?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekpas_vensters_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekpas_vensters_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekpas_vensters_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekpas_vensters_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekpas_vensters_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      xp_grootboek: {
        Row: {
          badge: string | null
          bedrag: number
          bron: string
          id: string
          teamdoel_id: string | null
          terugwerkend: boolean
          user_id: string
          verdiend_op: string
          weekdoel_id: string | null
        }
        Insert: {
          badge?: string | null
          bedrag: number
          bron: string
          id?: string
          teamdoel_id?: string | null
          terugwerkend?: boolean
          user_id: string
          verdiend_op?: string
          weekdoel_id?: string | null
        }
        Update: {
          badge?: string | null
          bedrag?: number
          bron?: string
          id?: string
          teamdoel_id?: string | null
          terugwerkend?: boolean
          user_id?: string
          verdiend_op?: string
          weekdoel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "xp_grootboek_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "xp_grootboek_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      goal_dashboard: {
        Row: {
          category: string | null
          created_at: string | null
          description: string | null
          id: string | null
          milestones_done: number | null
          milestones_total: number | null
          owner_id: string | null
          ritme: string | null
          status: string | null
          target_date: string | null
          title: string | null
          weekly_approved: number | null
          weekly_total: number | null
        }
        Insert: {
          category?: string | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          milestones_done?: never
          milestones_total?: never
          owner_id?: string | null
          ritme?: string | null
          status?: string | null
          target_date?: string | null
          title?: string | null
          weekly_approved?: never
          weekly_total?: never
        }
        Update: {
          category?: string | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          milestones_done?: never
          milestones_total?: never
          owner_id?: string | null
          ritme?: string | null
          status?: string | null
          target_date?: string | null
          title?: string | null
          weekly_approved?: never
          weekly_total?: never
        }
        Relationships: [
          {
            foreignKeyName: "goals_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_visible_streaks: {
        Row: {
          best_streak: number | null
          current_streak: number | null
          goal_id: string | null
          last_cycle_start: string | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_streaks_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal_dashboard"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_streaks_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_streaks_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "mijn_doelvelden"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_streaks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "mijn_profiel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_streaks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mijn_doelvelden: {
        Row: {
          available_hours_per_week: number | null
          id: string | null
          identity_statement: string | null
          max_points: number | null
          updated_at: string | null
        }
        Insert: {
          available_hours_per_week?: number | null
          id?: string | null
          identity_statement?: string | null
          max_points?: never
          updated_at?: string | null
        }
        Update: {
          available_hours_per_week?: number | null
          id?: string | null
          identity_statement?: string | null
          max_points?: never
          updated_at?: string | null
        }
        Relationships: []
      }
      mijn_profiel: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          display_name: string | null
          feeling: string | null
          feeling_own: string | null
          focus_areas: string[] | null
          id: string | null
          locale: string | null
          meldingsrust: string | null
          minutes_per_day: number | null
          notify_approval_received: boolean | null
          notify_approval_request: boolean | null
          notify_commitment_witness: boolean | null
          notify_cycle_summary: boolean | null
          notify_group_digest: boolean | null
          notify_por: boolean | null
          onboarded_at: string | null
          platform_beheerder: boolean | null
          quiet_from: number | null
          quiet_to: number | null
          reminder_enabled: boolean | null
          reminder_time: string | null
          reminder_tone: string | null
          share_moves_by_default: boolean | null
          tz: string | null
          updated_at: string | null
          vindbaar: boolean | null
          wants_own_goal: boolean | null
          week_start_day: number | null
          what_breaks_it: string[] | null
          when_i_do_it: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          display_name?: string | null
          feeling?: string | null
          feeling_own?: string | null
          focus_areas?: string[] | null
          id?: string | null
          locale?: string | null
          meldingsrust?: string | null
          minutes_per_day?: number | null
          notify_approval_received?: boolean | null
          notify_approval_request?: boolean | null
          notify_commitment_witness?: boolean | null
          notify_cycle_summary?: boolean | null
          notify_group_digest?: boolean | null
          notify_por?: boolean | null
          onboarded_at?: string | null
          platform_beheerder?: boolean | null
          quiet_from?: number | null
          quiet_to?: number | null
          reminder_enabled?: boolean | null
          reminder_time?: string | null
          reminder_tone?: string | null
          share_moves_by_default?: boolean | null
          tz?: string | null
          updated_at?: string | null
          vindbaar?: boolean | null
          wants_own_goal?: boolean | null
          week_start_day?: number | null
          what_breaks_it?: string[] | null
          when_i_do_it?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          display_name?: string | null
          feeling?: string | null
          feeling_own?: string | null
          focus_areas?: string[] | null
          id?: string | null
          locale?: string | null
          meldingsrust?: string | null
          minutes_per_day?: number | null
          notify_approval_received?: boolean | null
          notify_approval_request?: boolean | null
          notify_commitment_witness?: boolean | null
          notify_cycle_summary?: boolean | null
          notify_group_digest?: boolean | null
          notify_por?: boolean | null
          onboarded_at?: string | null
          platform_beheerder?: boolean | null
          quiet_from?: number | null
          quiet_to?: number | null
          reminder_enabled?: boolean | null
          reminder_time?: string | null
          reminder_tone?: string | null
          share_moves_by_default?: boolean | null
          tz?: string | null
          updated_at?: string | null
          vindbaar?: boolean | null
          wants_own_goal?: boolean | null
          week_start_day?: number | null
          what_breaks_it?: string[] | null
          when_i_do_it?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      aandeel_wacht_op_teamgenoot: { Args: { g: string }; Returns: boolean }
      aanvragers_van_groep: {
        Args: { p_group_id: string }
        Returns: {
          display_name: string
          request_id: string
        }[]
      }
      actief_organisatielid: {
        Args: { p_organization_id: string; p_user_id: string }
        Returns: boolean
      }
      activeer_weekplanstap:
        | {
            Args: { p_cycle_start_date: string; p_goal_id: string }
            Returns: Json
          }
        | {
            Args: {
              p_cycle_index: number
              p_cycle_start_date: string
              p_goal_id: string
            }
            Returns: Json
          }
      ai_dag_budget_cent: { Args: never; Returns: number }
      ai_dag_limiet: { Args: never; Returns: number }
      ai_invoer_max: { Args: never; Returns: number }
      ai_job_reservering_cent: { Args: never; Returns: number }
      ai_job_voorschot_cent: { Args: never; Returns: number }
      ai_jobkosten_cent: { Args: { p_cost_cents: number }; Returns: number }
      ai_kosten_per_week: {
        Args: { p_weken?: number }
        Returns: {
          gebruikers: number
          invoertokens: number
          jobs: number
          kosten_cent: number
          uitvoertokens: number
          week_start: string
        }[]
      }
      ai_tekst_bewaartermijn: { Args: never; Returns: string }
      ai_teksten_over_termijn: { Args: never; Returns: number }
      ai_verbruik: { Args: never; Returns: Json }
      alleenlezen_bewaking: {
        Args: never
        Returns: {
          helft: string
          opdracht: string
          tabel: string
        }[]
      }
      annuleer_adempauze: { Args: { p_id: string }; Returns: Json }
      applaus_bij: {
        Args: { p_completion_ids: string[] }
        Returns: {
          completion_id: string
          giver_id: string
          receiver_id: string
          soort: string
        }[]
      }
      applaus_melding_aan: { Args: never; Returns: boolean }
      applaus_melding_voor: {
        Args: { p_lokale_datum: string; p_user_id: string }
        Returns: boolean
      }
      applaus_plafond: { Args: never; Returns: number }
      applaus_soorten: { Args: never; Returns: string[] }
      archiefleesgat: {
        Args: never
        Returns: {
          bezwaar: string
          naam: string
        }[]
      }
      archiveer_groep: {
        Args: { p_bevestigd?: boolean; p_group_id: string }
        Returns: Json
      }
      archiveer_organisatie: {
        Args: { p_bevestigd?: boolean; p_organization_id: string }
        Returns: Json
      }
      barrierelezers: {
        Args: never
        Returns: {
          bezwaar: string
          naam: string
        }[]
      }
      beantwoord_groepsuitnodiging: {
        Args: { p_id: string; p_ja: boolean }
        Returns: Json
      }
      beantwoord_por: {
        Args: { p_antwoord: string; p_id: string }
        Returns: string
      }
      bedenktijd: { Args: never; Returns: string }
      belofteperiode_klopt: {
        Args: {
          p_nu: string
          p_start: string
          p_startdag: number
          p_tz: string
        }
        Returns: string
      }
      benoem_organisatiebeheerder: {
        Args: { p_organization_id: string; p_user_id: string }
        Returns: Json
      }
      beoordelaar_valt_weg: {
        Args: {
          p_goal_id: string
          p_groep: string
          p_lid: string
          p_owner: string
        }
        Returns: boolean
      }
      berichten_over: { Args: never; Returns: number }
      berichten_plafond: { Args: never; Returns: number }
      beslis_deadline_verzoek: {
        Args: { p_akkoord: boolean; p_note?: string; p_request_id: string }
        Returns: Json
      }
      beslis_lidmaatschapsverzoek: {
        Args: { p_naar: string; p_request_id: string }
        Returns: Json
      }
      beslis_weekbeloftes: {
        Args: { p_moment: string; p_owner_id: string }
        Returns: number
      }
      bevat_linkachtige_tekst: { Args: { p_tekst: string }; Returns: boolean }
      bevestig_delen: {
        Args: {
          p_bevestigd: boolean
          p_goal_id: string
          p_group_id: string
          p_zichtbaarheid: string
        }
        Returns: Json
      }
      bevestig_week_zelf: {
        Args: { p_completion_id: string }
        Returns: undefined
      }
      bevestigingen_van_mijn_weken: {
        Args: { p_weekly_goal_ids: string[] }
        Returns: {
          approval_id: string
          avatar_url: string
          beoordelaar_bestaat: boolean
          bevestigd_op: string
          naam: string
          weekly_goal_id: string
          zin: string
        }[]
      }
      bevestigingsstand: {
        Args: { p_completion_id: string }
        Returns: {
          gedaan: number
          group_id: string
          nodig: number
        }[]
      }
      bevroren_drempel: {
        Args: { p_completion: string; p_groep: string; p_zelf: boolean }
        Returns: number
      }
      bewaar_proefplan: {
        Args: {
          p_dagen: number
          p_doel: string
          p_drukte: string
          p_ervaring: string
        }
        Returns: Json
      }
      bewijseis_allowlist: { Args: never; Returns: string[] }
      bijlage_bewaartermijn: { Args: never; Returns: string }
      blokkade_met_groep: {
        Args: { p_group_id: string; p_user: string }
        Returns: boolean
      }
      blokkade_tussen: { Args: { p_a: string; p_b: string }; Returns: boolean }
      blokkades_plafond: { Args: never; Returns: number }
      blokkeer: { Args: { p_user: string }; Returns: Json }
      buddygroepnaam: { Args: { p_categorie: string }; Returns: string }
      buddyzoek_stand:
        | {
            Args: { p_goal_id: string }
            Returns: {
              group_id: string
              nog_nodig: number
              sinds: string
              status: string
              verloopt: string
            }[]
          }
        | {
            Args: { p_goal_id: string; p_vandaag: string }
            Returns: {
              group_id: string
              nog_nodig: number
              sinds: string
              status: string
              verloopt: string
            }[]
          }
      buddyzoekopdrachten_over: { Args: never; Returns: number }
      check_waarden: {
        Args: { p_constraint: string; p_tabel: string }
        Returns: string[]
      }
      code_zonder_commentaar: { Args: { p_bron: string }; Returns: string }
      commitment_zichtbaar_voor_groep: { Args: never; Returns: string[] }
      commitment_zichtbaar_voor_persoon: { Args: never; Returns: string[] }
      commitments_plafond: { Args: never; Returns: number }
      create_group: {
        Args: {
          group_name: string
          huddle_day?: number
          tz?: string
          zichtbaarheid?: string
        }
        Returns: Json
      }
      dagafvinkingen_over: { Args: never; Returns: number }
      dagafvinkingen_plafond: { Args: never; Returns: number }
      dagplafondvenster_bewaking: {
        Args: never
        Returns: {
          bezwaar: string
          functie: string
          tabel: string
          trigger_naam: string
          venster: string
        }[]
      }
      dagteller_stand: {
        Args: {
          p_domein: string
          p_sleutel: string
          p_soort: string
          p_venster: string
        }
        Returns: number
      }
      dagzetten_plafond: { Args: never; Returns: number }
      ddl_rechten_in_de_api: {
        Args: never
        Returns: {
          eigenaar: string
          recht: string
          rol: string
          waar: string
        }[]
      }
      ddl_rechten_van_service_role: { Args: never; Returns: boolean }
      deblokkeer: { Args: { p_user: string }; Returns: Json }
      deel_prestatie: {
        Args: { p_badge: string; p_group_id: string }
        Returns: Json
      }
      deelt_groep_met_eigenaar: { Args: { g: string }; Returns: boolean }
      deelt_open_groep_met_doel: { Args: { g: string }; Returns: boolean }
      definer_bewaking: {
        Args: never
        Returns: {
          bezwaar: string
          naam: string
        }[]
      }
      dien_opnieuw_in: {
        Args: {
          p_achieved_level: string
          p_attachment_url?: string
          p_note?: string
          p_weekly_goal_id: string
        }
        Returns: Json
      }
      doel_wacht_op_bevestiging: {
        Args: { p_goal: string; p_group: string }
        Returns: boolean
      }
      doeldatum: {
        Args: { p_eigenaar: string; p_goal_id: string }
        Returns: string
      }
      doelen_plafond: { Args: never; Returns: number }
      doelgebeurtenissen_plafond: { Args: never; Returns: number }
      doelinterviews_plafond: { Args: never; Returns: number }
      doelkoppelingen_plafond: { Args: never; Returns: number }
      doelperiode: {
        Args: { p_target: string; p_vandaag: string }
        Returns: number
      }
      domeinregel3_bewaking: {
        Args: never
        Returns: {
          ontbreekt: string
          slot: string
        }[]
      }
      drempel_haalbaar: {
        Args: {
          p_completion_id: string
          p_groep: string
          p_lid: string
          p_owner: string
          p_spoken?: boolean
        }
        Returns: boolean
      }
      eigenaarsdatum: { Args: { uid: string }; Returns: string }
      feedback_voor_beheerder: {
        Args: { p_limit?: number; p_na_at?: string; p_na_id?: string }
        Returns: {
          created_at: string
          id: string
          tekst: string
        }[]
      }
      foto_gedeeld_met_mij: {
        Args: { p_completion_id: string }
        Returns: boolean
      }
      functie_vingerafdrukken: {
        Args: never
        Returns: {
          kaal: string
          naam: string
          ruw: string
        }[]
      }
      functies_met_uitvoerrecht: {
        Args: never
        Returns: {
          handtekening: string
          naam: string
          rol: string
        }[]
      }
      gedeeld_in_groep: {
        Args: {
          p_group_id: string
          p_limit?: number
          p_voor?: string
          p_voor_id?: string
        }
        Returns: {
          attachment_url: string
          avatar_url: string
          display_name: string
          gedeeld_op: string
          note: string
          user_id: string
          weekly_goal_id: string
          weekly_title: string
        }[]
      }
      geef_applaus: {
        Args: { p_completion_id: string; p_group_id: string; p_soort: string }
        Returns: Json
      }
      generate_invite_code: { Args: never; Returns: string }
      getuigenissen: {
        Args: never
        Returns: {
          body: string
          confirmed_at: string
          created_at: string
          eigenaar_naam: string
          id: string
          status: string
          type: string
        }[]
      }
      getuigenissen_voor: {
        Args: { p_user_id: string }
        Returns: {
          commitment_id: string
          eigenaar_naam: string
        }[]
      }
      goal_event_sleutels_kloppen: {
        Args: { p_nieuw: Json; p_oud: Json; p_type: string }
        Returns: boolean
      }
      goal_events_bewaking: {
        Args: never
        Returns: {
          bezwaar: string
          gebeurtenis: string
        }[]
      }
      goedkeuring_nodig: {
        Args: { p_weekly_goal_id: string }
        Returns: boolean
      }
      goedkeuring_vereist_nu: { Args: { p_goal_id: string }; Returns: boolean }
      goedkeuringen_plafond: { Args: never; Returns: number }
      goedkeuringsdrempel_gehaald: {
        Args: { p_completion_id: string }
        Returns: boolean
      }
      groep_dagzetten: {
        Args: { p_group_id: string; p_limiet?: number; p_na?: string }
        Returns: {
          body: string
          id: string
          local_date: string
          naam: string
          van_mij: boolean
        }[]
      }
      groep_deelleden: {
        Args: { p_group_id: string }
        Returns: {
          sinds: string
          user_id: string
        }[]
      }
      groep_deze_week: {
        Args: { p_group_id: string; p_period_start: string }
        Returns: {
          bezig: boolean
          user_id: string
        }[]
      }
      groep_helden: {
        Args: { p_group_id: string; p_limit?: number; p_offset?: number }
        Returns: {
          display_name: string
          hero_key: string
          totaal: number
          trigger: string
          user_id: string
        }[]
      }
      groep_kan_uitnodigen: { Args: { p_group_id: string }; Returns: boolean }
      groep_klassement: {
        Args: { p_group_id: string; p_limit?: number; p_offset?: number }
        Returns: {
          display_name: string
          positie: number
          punten: number
          total_members: number
          user_id: string
        }[]
      }
      groep_pauzes: {
        Args: { p_group_id: string }
        Returns: {
          soort: string
          user_id: string
        }[]
      }
      groep_teller: { Args: { p_group_id: string }; Returns: Json }
      groep_xp: {
        Args: { p_group_id: string; p_limit?: number; p_offset?: number }
        Returns: {
          niveau: number
          totaal: number
          user_id: string
        }[]
      }
      groepschat: {
        Args: {
          p_before_at?: string
          p_before_id?: string
          p_group_id: string
          p_limit?: number
        }
        Returns: {
          actor_id: string
          actor_name: string
          attachment_name: string
          attachment_url: string
          body: string
          created_at: string
          id: string
          payload: Json
          sender_avatar: string
          sender_id: string
          sender_name: string
          subject_id: string
          subject_name: string
          system_event: string
          type: string
        }[]
      }
      groepsdatum: { Args: { gid: string }; Returns: string }
      groepsdigest_aan: { Args: never; Returns: boolean }
      groepsdigest_dagmax: { Args: never; Returns: number }
      groepsdigest_gebeurtenissen: { Args: never; Returns: string[] }
      groepsdigest_voor: {
        Args: { p_lokale_datum: string; p_user_id: string }
        Returns: {
          groepsnaam: string
          group_id: string
        }[]
      }
      groepsgebeurtenissen_plafond: { Args: never; Returns: number }
      groepsgebeurtenissen_telt_mee: {
        Args: { p_type: string }
        Returns: boolean
      }
      groepsgenoot_zichtbare_weekdoelen: { Args: never; Returns: string[] }
      groepskaart_signalen: {
        Args: { p_group_ids: string[] }
        Returns: {
          group_id: string
          laatste_applaus_op: string
          laatste_bericht_op: string
          leden: Json
        }[]
      }
      groepssamenvatting_voor: {
        Args: { p_tot: string; p_user_id: string; p_van: string }
        Returns: {
          groepsnaam: string
          group_id: string
        }[]
      }
      groepsuitdaging: { Args: { p_group_id: string }; Returns: Json }
      groepsuitnodiging_geldig: { Args: { p_id: string }; Returns: boolean }
      group_overview: {
        Args: {
          p_group_id: string
          p_limit?: number
          p_na_joined_at?: string
          p_na_user_id?: string
          p_period_start: string
        }
        Returns: {
          avatar_url: string
          best_streak: number
          closed_this_period: boolean
          current_streak: number
          display_name: string
          goal_id: string
          goal_target_date: string
          goal_title: string
          joined_at: string
          last_cycle_start: string
          member_status: string
          milestones_done: number
          milestones_total: number
          role: string
          total_members: number
          user_id: string
        }[]
      }
      handel_melding_af: {
        Args: { p_report_id: string; p_status: string }
        Returns: Json
      }
      heeft_nog_beoordelaar: {
        Args: { p_goal_id: string; p_owner: string }
        Returns: boolean
      }
      herbereken_reeks: {
        Args: { p_goal_id: string; p_user_id: string }
        Returns: undefined
      }
      herbereken_risico: { Args: { p_goal_id: string }; Returns: string }
      herkans_uurjob: { Args: { p_job: string }; Returns: number }
      heropen_groep: {
        Args: { p_bevestigd?: boolean; p_group_id: string }
        Returns: Json
      }
      herorden_mijlpalen: {
        Args: { p_goal_id: string; p_ids: string[] }
        Returns: Json
      }
      herorden_weekplan: {
        Args: { p_goal_id: string; p_ids: string[] }
        Returns: Json
      }
      herstel_stuurloze_straf: {
        Args: {
          p_actie: string
          p_bevestigd?: boolean
          p_commitment_id: string
          p_getuige?: string
        }
        Returns: Json
      }
      herstel_weekdoelstatus: { Args: { p_goal_id?: string }; Returns: number }
      houd_straf: {
        Args: { p_bevestigd: boolean; p_commitment_id: string }
        Returns: Json
      }
      indexdekking_bewaking: {
        Args: never
        Returns: {
          constraint_naam: string
          kolommen: string
          tabel: string
        }[]
      }
      initplan_bewaking: {
        Args: never
        Returns: {
          deel: string
          policy: string
          tabel: string
        }[]
      }
      intrekvenster_bewaking: {
        Args: never
        Returns: {
          bevinding: string
        }[]
      }
      intrekvenster_minuten: { Args: never; Returns: number }
      invite_preview: { Args: { code: string }; Returns: Json }
      is_aandeel_van_een_ander: { Args: { g: string }; Returns: boolean }
      is_expo_pushtoken: { Args: { p_token: string }; Returns: boolean }
      is_group_admin: { Args: { gid: string }; Returns: boolean }
      is_group_member: { Args: { gid: string }; Returns: boolean }
      is_kale_auth_uid: { Args: { p_uitdrukking: string }; Returns: boolean }
      is_organisatiebeheerder: {
        Args: { p_organization_id: string }
        Returns: boolean
      }
      is_organisatielid: {
        Args: { p_organization_id: string }
        Returns: boolean
      }
      is_p256_punt: { Args: { p_punt: string }; Returns: boolean }
      is_platform_beheerder: { Args: never; Returns: boolean }
      is_pushdienst: { Args: { p_endpoint: string }; Returns: boolean }
      is_teambeheerder: { Args: { gid: string }; Returns: boolean }
      is_teamgroep: { Args: { p_group_id: string }; Returns: boolean }
      join_group_with_code: { Args: { code: string }; Returns: Json }
      kan_beoordeeld_worden: {
        Args: { p_goal_id: string; p_owner_id: string }
        Returns: boolean
      }
      kanonieke_handtekeningen: {
        Args: { p_signaturen: string[] }
        Returns: {
          invoer: string
          kanoniek: string
        }[]
      }
      ketting_drempels: { Args: never; Returns: number[] }
      ketting_stand: {
        Args: { p_group_id: string; p_period_start: string }
        Returns: Json
      }
      keur_teamdoel_goed: { Args: { p_team_goal_id: string }; Returns: Json }
      keur_vastgelopen_goedkeuringen_goed: {
        Args: { p_owner_ids?: string[]; p_termijn_dagen?: number }
        Returns: number
      }
      klassement_boekingen: {
        Args: { p_group_id: string }
        Returns: {
          delta: number
          telt_op: string
          user_id: string
        }[]
      }
      klassement_standen: {
        Args: { p_group_id: string }
        Returns: {
          punten: number
          user_id: string
        }[]
      }
      koppelbare_doelen: {
        Args: { p_group_id: string }
        Returns: {
          category: string | null
          created_at: string | null
          description: string | null
          id: string | null
          milestones_done: number | null
          milestones_total: number | null
          owner_id: string | null
          ritme: string | null
          status: string | null
          target_date: string | null
          title: string | null
          weekly_approved: number | null
          weekly_total: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "goal_dashboard"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      koppeling_leesbaar: {
        Args: { p_goal: string; p_group: string }
        Returns: boolean
      }
      ledenplafond: { Args: { gid: string }; Returns: number }
      leesroute_bewaking: {
        Args: never
        Returns: {
          bezwaar: string
          naam: string
        }[]
      }
      lid_deelt_met_groep: {
        Args: { p_group_id: string; p_user_id: string }
        Returns: boolean
      }
      lid_heeft_onbevestigd_gezondheidsdoel: {
        Args: { p_user: string }
        Returns: boolean
      }
      lid_van_levende_groep: { Args: { gid: string }; Returns: boolean }
      lid_van_open_groep: { Args: { gid: string }; Returns: boolean }
      lidmaatschapsverzoeken_over: { Args: never; Returns: number }
      lijn_migratieregister_uit: {
        Args: { p_paren: Json }
        Returns: {
          naam: string
          naar: string
          uitkomst: string
          van: string
        }[]
      }
      maak_organisatie: { Args: { p_naam: string }; Returns: Json }
      maak_seizoensrecaps: {
        Args: { p_group_ids?: string[]; p_op?: string }
        Returns: Json
      }
      maak_straffen_verschuldigd:
        | { Args: { p_owner_id: string }; Returns: number }
        | { Args: { p_owner_id: string; p_vandaag: string }; Returns: number }
      maak_teamdoel: {
        Args: {
          p_beschrijving?: string
          p_group_id: string
          p_streefdatum: string
          p_titel: string
        }
        Returns: Json
      }
      maak_teamgroep: {
        Args: {
          p_huddledag?: number
          p_naam: string
          p_organization_id: string
          p_tz?: string
          p_zichtbaarheid?: string
        }
        Returns: Json
      }
      mag_bewijs_zien: { Args: { p_completion_id: string }; Returns: boolean }
      mag_bewijsfoto_lezen: { Args: { pad: string }; Returns: boolean }
      mag_groep_lezen: { Args: { gid: string }; Returns: boolean }
      mag_melding_als_afspraak: {
        Args: {
          p_group_id: string
          p_reporter_id: string
          p_soort: string
          p_subject_id: string
        }
        Returns: boolean
      }
      mag_melding_als_beheerder: {
        Args: { p_group_id: string }
        Returns: boolean
      }
      mag_melding_als_escalatie: {
        Args: { p_group_id: string; p_subject_id: string }
        Returns: boolean
      }
      mag_open_week_zien: {
        Args: { p_weekly_goal_id: string }
        Returns: boolean
      }
      mag_weekdoel_van_mij: { Args: { w: string }; Returns: boolean }
      meld: {
        Args: {
          p_group_id: string
          p_message_id?: string
          p_reden?: string
          p_subject_id?: string
          p_toelichting?: string
        }
        Returns: Json
      }
      meld_uitdaging: {
        Args: {
          p_group_id: string
          p_reden?: string
          p_toelichting?: string
          p_uitdaging_id: string
        }
        Returns: Json
      }
      meld_zin_terug: {
        Args: {
          p_approval_id: string
          p_reden?: string
          p_toelichting?: string
        }
        Returns: Json
      }
      meldingen_over: { Args: never; Returns: number }
      migratieregister: {
        Args: never
        Returns: {
          naam: string
          versie: string
        }[]
      }
      mijlpalen_plafond: { Args: never; Returns: number }
      mijn_aandeel_is_los: { Args: { p_goal_id: string }; Returns: boolean }
      mijn_bevestigingsstanden: {
        Args: { p_weekly_goal_ids: string[] }
        Returns: {
          gedaan: number
          nodig: number
          weekly_goal_id: string
        }[]
      }
      mijn_blokkades: {
        Args: never
        Returns: {
          created_at: string
          display_name: string
          user_id: string
        }[]
      }
      mijn_datum: { Args: never; Returns: string }
      mijn_groepstoestemmingen: {
        Args: { p_group_id?: string }
        Returns: {
          antwoord: string
          beantwoord_op: string
          group_id: string
          group_name: string
          kan_vragen: boolean
        }[]
      }
      mijn_groepsuitnodigingen: {
        Args: never
        Returns: {
          created_at: string
          groepsnaam: string
          id: string
          uitnodiger_voornaam: string
        }[]
      }
      mijn_klassementen: {
        Args: { p_limit?: number; p_na_at?: string; p_na_id?: string }
        Returns: {
          cursor_at: string
          display_name: string
          group_id: string
          group_name: string
          positie: number
          punten: number
          total_groups: number
          total_members: number
          user_id: string
        }[]
      }
      mijn_porantwoorden: {
        Args: never
        Returns: {
          antwoord: string
          avatar_url: string
          display_name: string
          id: string
          ontvanger_id: string
        }[]
      }
      mijn_porren: {
        Args: never
        Returns: {
          avatar_url: string
          display_name: string
          gever_id: string
          id: string
        }[]
      }
      mijn_proefplan: { Args: { p_sleutel?: string }; Returns: Json }
      mijn_voltooiingsmomenten: {
        Args: { p_vanaf?: string }
        Returns: {
          cycle_start_date: string
          submitted_at: string
          superseded_by: string
        }[]
      }
      mijn_weekdelingen: {
        Args: { p_weekly_goal_id: string }
        Returns: {
          bevestigd: boolean
          completion_id: string
          deelt_foto: boolean
          deelt_notitie: boolean
          gevoelig: boolean
          group_id: string
          group_name: string
          heeft_foto: boolean
          heeft_notitie: boolean
          mag_delen: boolean
        }[]
      }
      mijn_weken_zonder_termijn: {
        Args: { p_weekly_goal_ids: string[] }
        Returns: {
          weekly_goal_id: string
        }[]
      }
      mijn_xp: {
        Args: never
        Returns: {
          drempel_huidig: number
          drempel_volgende: number
          niveau: number
          totaal: number
        }[]
      }
      moderatiepoort: { Args: never; Returns: boolean }
      neem_aandeel: {
        Args: { p_antwoord?: string; p_team_goal_id: string; p_titel?: string }
        Returns: Json
      }
      neem_todo_voorstel: { Args: { p_job_id: string }; Returns: Json }
      neem_uurjob_slot: { Args: { p_job: string }; Returns: boolean }
      nodig_uit_voor_groep: {
        Args: { p_bevestigd?: boolean; p_group_id: string; p_ontvanger: string }
        Returns: Json
      }
      ontdek_groepen: {
        Args: {
          p_categorie?: string
          p_limit?: number
          p_offset?: number
          p_taal?: string
        }
        Returns: {
          categorie: string
          group_id: string
          huddle_day: number
          leden: number
          naam: string
          omschrijving: string
          totaal: number
          voertaal: string
        }[]
      }
      onveranderlijkheid_bewaking: {
        Args: never
        Returns: {
          functie: string
          heeft_grendel: boolean
          kolom: string
          tabel: string
          trigger_naam: string
        }[]
      }
      oogst_uurjob_antwoorden: { Args: never; Returns: number }
      open_adempauzeroutes: {
        Args: never
        Returns: {
          cycle_start_date: string
          goal_id: string
          pas_terug: boolean
        }[]
      }
      open_weekpasvensters: {
        Args: never
        Returns: {
          cycle_start_date: string
          goal_id: string
          venster_tot: string
        }[]
      }
      openstaande_beoordelingen: {
        Args: { p_limit?: number; p_na_at?: string; p_na_id?: string }
        Returns: {
          achieved_level: string
          approvals_done: number
          approvals_required: number
          attachment_url: string
          ceiling_text: string
          completion_id: string
          floor_text: string
          goal_title: string
          group_id: string
          note: string
          owner_avatar: string
          owner_id: string
          owner_name: string
          submitted_at: string
          total_open: number
          weekly_goal_id: string
          weekly_title: string
        }[]
      }
      openstaande_meldingen: {
        Args: { p_limit?: number; p_na_at?: string; p_na_id?: string }
        Returns: {
          bericht_kopie: string
          created_at: string
          groepsnaam: string
          group_id: string
          id: string
          meldingen_over_onderwerp: number
          onderwerp_naam: string
          onderwerp_vertrokken: boolean
          reden: string
          soort: string
          status: string
          subject_id: string
          toelichting: string
          via_escalatie: boolean
        }[]
      }
      or_takken: {
        Args: { p_alleen_dieper?: boolean; p_diepte?: number; p_expr: string }
        Returns: string[]
      }
      organisatie_is_gearchiveerd: {
        Args: { p_organization_id: string }
        Returns: boolean
      }
      organisatie_uitnodigcode: {
        Args: { p_organization_id: string }
        Returns: Json
      }
      organisatieleden: {
        Args: {
          p_limit?: number
          p_na_user_id?: string
          p_organization_id: string
        }
        Returns: {
          display_name: string
          role: string
          user_id: string
        }[]
      }
      organisatieteams: {
        Args: { p_limit?: number; p_na_id?: string; p_organization_id: string }
        Returns: {
          id: string
          name: string
        }[]
      }
      plaats_systeembericht: {
        Args: {
          p_actor_id?: string
          p_body: string
          p_event: string
          p_group_id: string
          p_payload?: Json
          p_subject_id?: string
        }
        Returns: undefined
      }
      plaats_systeembericht_in_doelgroepen: {
        Args: {
          p_actor_id?: string
          p_body: string
          p_event: string
          p_goal_id: string
          p_payload?: Json
          p_subject_id?: string
        }
        Returns: undefined
      }
      plan_adempauze: {
        Args: {
          p_ends_cycle: string
          p_goal_id: string
          p_starts_cycle: string
        }
        Returns: Json
      }
      por: {
        Args: { p_group_id: string; p_ontvanger: string }
        Returns: string
      }
      porbare_leden: {
        Args: { p_group_id: string }
        Returns: {
          al_gepord: boolean
          user_id: string
        }[]
      }
      porpush_aan: { Args: never; Returns: boolean }
      porpush_voor: {
        Args: { p_lokale_datum: string; p_user_id: string }
        Returns: boolean
      }
      porren_gezien: { Args: { p_ids: string[] }; Returns: undefined }
      porren_uit: { Args: never; Returns: boolean }
      prestatie_deelbaar: { Args: { p_badge: string }; Returns: boolean }
      prestatie_delen_dagmax: { Args: never; Returns: number }
      proefplan_termijn: { Args: never; Returns: string }
      profiel_doelen_van_lid: {
        Args: { p_limit?: number; p_offset?: number; p_user: string }
        Returns: {
          categorie: string
          goal_id: string
          mijlpalen_klaar: number
          mijlpalen_totaal: number
          titel: string
          voltooid: boolean
        }[]
      }
      profiel_groepen_van_lid: {
        Args: { p_user: string }
        Returns: {
          group_id: string
          icoon: string
          naam: string
        }[]
      }
      profiel_van_lid: {
        Args: { p_user: string }
        Returns: {
          avatar_url: string
          ben_ik: boolean
          display_name: string
          id: string
        }[]
      }
      profiel_weekdoelen_van_lid: {
        Args: { p_user: string }
        Returns: {
          goal_id: string
          plafond: string
          plafond_dagen: number
          titel: string
          vloer: string
          vloer_dagen: number
        }[]
      }
      pushtokens_plafond: { Args: never; Returns: number }
      realtime_bewaking: {
        Args: never
        Returns: {
          in_publicatie: boolean
          replica_identity: string
          tabel: string
        }[]
      }
      registreer_push_token: {
        Args: {
          p_auth?: string
          p_p256dh?: string
          p_platform: string
          p_token: string
        }
        Returns: Json
      }
      roep_uurjob_aan: { Args: { p_job: string }; Returns: number }
      rond_doel_af: { Args: { p_goal_id: string }; Returns: Json }
      rotate_invite_code: { Args: { p_group_id: string }; Returns: Json }
      ruim_todo_voorstellen_op: { Args: never; Returns: number }
      ruim_uitdagingen_op: { Args: never; Returns: undefined }
      schone_naam: { Args: { p_ruw: string }; Returns: string }
      schrijfrechten_bewaking: {
        Args: never
        Returns: {
          recht: string
          rol: string
          tabel: string
        }[]
      }
      schuif_weekdoel_door: {
        Args: { p_cycle_start_date: string; p_weekly_goal_id: string }
        Returns: Json
      }
      seizoensgrens: {
        Args: { p_cadence: string; p_op?: string; p_tz: string }
        Returns: {
          is_acht_uur: boolean
          is_eerste_dag: boolean
          season_end: string
          season_start: string
        }[]
      }
      seizoensrecap_cijfers: {
        Args: { p_group_id: string; p_tot: string; p_van: string }
        Returns: {
          mijlpalen: number
          schakels: number
          weken: number
        }[]
      }
      serverklok_default: {
        Args: { p_kolomnummer: number; p_tabel: unknown }
        Returns: boolean
      }
      set_invite_revoked: {
        Args: { p_group_id: string; p_revoked: boolean }
        Returns: Json
      }
      shares_group_with_goal: { Args: { g: string }; Returns: boolean }
      shares_group_with_user: { Args: { other: string }; Returns: boolean }
      slaap_stille_groepen: {
        Args: { p_dagen?: number; p_group_ids?: string[] }
        Returns: number
      }
      sleutelzetters: {
        Args: never
        Returns: {
          bezwaar: string
          naam: string
        }[]
      }
      sluit_uurjob_venster: { Args: { p_job: string }; Returns: boolean }
      sluit_verstreken_weken_af: {
        Args: { p_grens: string; p_owner_id: string }
        Returns: {
          gemist: number
          geraakte_doelen: string[]
          gered: number
          mislukt: number
          vrijgesteld: number
        }[]
      }
      sluit_weekdoel_af: { Args: { p_weekly_goal_id: string }; Returns: Json }
      standaardrechten_bewaking: {
        Args: never
        Returns: {
          bereik: string
          eigenaar: string
          recht: string
          rol: string
        }[]
      }
      start_groepsuitdaging: {
        Args: {
          p_bevestigd?: boolean
          p_group_id: string
          p_regels?: string
          p_start: string
          p_weken: number
        }
        Returns: Json
      }
      start_weekplanstap: {
        Args: { p_cycle_start_date: string; p_step_id: string }
        Returns: Json
      }
      stempel_dekt_week: { Args: { p_completion_id: string }; Returns: boolean }
      stop_groepsuitdaging: {
        Args: { p_bevestigd?: boolean; p_group_id: string }
        Returns: Json
      }
      straf_groepsband_klopt: {
        Args: { p_goal_id: string; p_group_id: string }
        Returns: boolean
      }
      straf_groepsband_klopt_voor_mij: {
        Args: { p_goal_id: string; p_group_id: string }
        Returns: boolean
      }
      straf_teamband_klopt: {
        Args: { p_goal_id: string; p_lezer: string }
        Returns: boolean
      }
      straf_teamband_klopt_voor_mij: {
        Args: { p_goal_id: string }
        Returns: boolean
      }
      straffen_bij_uitstelverzoek: {
        Args: { p_goal_ids: string[] }
        Returns: {
          goal_id: string
        }[]
      }
      stuur_feedback: { Args: { p_tekst: string }; Returns: Json }
      systeembericht_allowlist: { Args: never; Returns: string[] }
      taken_plafond: { Args: never; Returns: number }
      te_beoordelen_voor: {
        Args: { p_user_id: string }
        Returns: {
          completion_id: string
          owner_id: string
          owner_name: string
        }[]
      }
      teambalk: { Args: { p_team_goal_id: string }; Returns: number }
      teamdoel_afrondstand: {
        Args: { p_team_goal_id: string }
        Returns: {
          door_mij: boolean
          gevraagd: boolean
        }[]
      }
      teamdoelen_wachtend: {
        Args: { p_team_goal_ids: string[] }
        Returns: string[]
      }
      teamgroep_mag_prestatie_delen: { Args: never; Returns: boolean }
      tegenvaller_woorden: { Args: never; Returns: string[] }
      tekstgrenzen_bewaking: {
        Args: never
        Returns: {
          kolom: string
          tabel: string
        }[]
      }
      tel_dagteller: {
        Args: {
          p_domein: string
          p_erbij?: number
          p_plafond: number
          p_sleutel: string
          p_soort: string
          p_venster: string
          p_wat: string
        }
        Returns: number
      }
      teruggedraaide_straffen_voor: {
        Args: { p_user_id: string }
        Returns: {
          commitment_id: string
          eigenaar_naam: string
        }[]
      }
      tijdstempel_bewaking: {
        Args: never
        Returns: {
          bezwaar: string
          kolom: string
          tabel: string
        }[]
      }
      tip_bevat_emoji: { Args: { p_tekst: string }; Returns: boolean }
      tip_noemt_tegenvaller: { Args: { p_tekst: string }; Returns: boolean }
      todo_fotos_plafond: { Args: never; Returns: number }
      todo_voorstel_dag_limiet: { Args: never; Returns: number }
      todo_voorstel_tekst_max: { Args: never; Returns: number }
      treed_terug_als_organisatiebeheerder: {
        Args: { p_organization_id: string }
        Returns: Json
      }
      trek_dagzet_terug: { Args: { p_dagzet_id: string }; Returns: Json }
      trek_deadline_verzoek_in: {
        Args: { p_request_id: string }
        Returns: Json
      }
      trek_goedkeuring_in: { Args: { p_approval_id: string }; Returns: Json }
      trek_lidmaatschapsaanvraag_in: {
        Args: { p_group_id: string }
        Returns: Json
      }
      trek_teamdoel_afronding_in: {
        Args: { p_team_goal_id: string }
        Returns: Json
      }
      triggerfuncties_in_de_api: {
        Args: never
        Returns: {
          anon: boolean
          functie: string
          geauthenticeerd: boolean
        }[]
      }
      uitnodigbare_groepen_voor: {
        Args: { p_ontvanger: string }
        Returns: {
          group_id: string
          legt_vast: boolean
          naam: string
        }[]
      }
      uitnodigingscode_bewaking: {
        Args: never
        Returns: {
          alfabet_lengte: number
          code_lengte: number
          drempel: number
          gebruikt_csprng: boolean
        }[]
      }
      uitzetting_in_de_keten: {
        Args: { p_goal_id: string; p_owner: string }
        Returns: boolean
      }
      uurjob_hartslag: {
        Args: { p_uren?: number }
        Returns: {
          aangevraagd: number
          geslaagd: number
          herkansingen: number
          job: string
          laatste_geslaagd: string
          mislukt: number
          open: number
        }[]
      }
      vastgelopen_goedkeuringen: {
        Args: never
        Returns: {
          beurt_bij_eigenaar: boolean
          completion_id: string
          cycle_start_date: string
          goal_id: string
          owner_id: string
          reden: string
        }[]
      }
      verbruik_weekpas: {
        Args: {
          p_cycle_start_date: string
          p_goal_id: string
          p_user_id: string
        }
        Returns: boolean
      }
      verdien_badges: { Args: { p_user_id: string }; Returns: number }
      verdien_weekpassen: {
        Args: { p_goal_id: string; p_user_id: string }
        Returns: undefined
      }
      vereiste_goedkeuringen: {
        Args: { p_group_id: string; p_owner: string }
        Returns: number
      }
      verlaat_groep: {
        Args: {
          p_bevestigd?: boolean
          p_group_id: string
          p_nieuwe_beheerder?: string
        }
        Returns: Json
      }
      verlaat_organisatie: {
        Args: { p_organization_id: string }
        Returns: Json
      }
      verloop_buddyzoekopdrachten: { Args: { p_nu: string }; Returns: number }
      verlopen_avatars: {
        Args: { p_limiet?: number }
        Returns: {
          pad: string
          reden: string
        }[]
      }
      verlopen_bewijsfotos: {
        Args: { p_limiet?: number }
        Returns: {
          pad: string
          reden: string
        }[]
      }
      verlopen_chatdocs: {
        Args: { p_limiet?: number }
        Returns: {
          pad: string
          reden: string
        }[]
      }
      verlopen_chatfotos: {
        Args: { p_limiet?: number }
        Returns: {
          pad: string
          reden: string
        }[]
      }
      verlopen_todofotos: {
        Args: { p_limiet?: number }
        Returns: {
          pad: string
          reden: string
        }[]
      }
      vernieuw_organisatiecode: {
        Args: { p_intrekken?: boolean; p_organization_id: string }
        Returns: Json
      }
      ververs_goedkeuring_vereist: {
        Args: { p_goal_ids: string[] }
        Returns: undefined
      }
      verwachte_weekdoelstatus: {
        Args: { p_weekly_goal_id: string }
        Returns: string
      }
      verwijder_doel: { Args: { p_goal_id: string }; Returns: Json }
      verwijder_lid: {
        Args: { p_bevestigd?: boolean; p_group_id: string; p_user_id: string }
        Returns: Json
      }
      verwijder_mijn_account: { Args: never; Returns: Json }
      verwijder_weekdoel: { Args: { p_weekly_goal_id: string }; Returns: Json }
      verzoekers_eerder_lid: {
        Args: { p_group_id: string }
        Returns: {
          op: string
          soort: string
          user_id: string
        }[]
      }
      viewrechten_bewaking: {
        Args: never
        Returns: {
          recht: string
          rol: string
          view_naam: string
        }[]
      }
      vindbaar_voor_mij: { Args: { other: string }; Returns: boolean }
      volgorde_bewaking: {
        Args: never
        Returns: {
          bevinding: string
          tabel: string
        }[]
      }
      volgorde_register: {
        Args: never
        Returns: {
          indexnaam: string
          kolom: string
          reden: string
          tabel: string
        }[]
      }
      voltooiing_bewijs: {
        Args: { p_completion_id: string }
        Returns: {
          attachment_url: string
          note: string
        }[]
      }
      voltooiingen_plafond: { Args: never; Returns: number }
      vorm_buddygroepen: {
        Args: { p_max_groepen?: number; p_vandaag: string }
        Returns: Json
      }
      vorm_een_buddygroep: { Args: { p_rijen: string[] }; Returns: string }
      vraag_ai_job: {
        Args: { p_goal_id: string; p_input: Json; p_kind: string }
        Returns: Json
      }
      vraag_deadline_verschuiving: {
        Args: {
          p_goal_id: string
          p_group_id: string
          p_new_date: string
          p_reason: string
        }
        Returns: Json
      }
      vraag_lidmaatschap_aan: {
        Args: { p_bericht?: string; p_group_id: string }
        Returns: Json
      }
      vraag_teamdoel_afronding: {
        Args: { p_team_goal_id: string }
        Returns: Json
      }
      vraag_todo_voorstel: {
        Args: { p_tekst: string; p_toestemming: string }
        Returns: Json
      }
      wacht_op_eigen_beoordelaarshandelingen: {
        Args: never
        Returns: undefined
      }
      websleutel_octetten: { Args: { p_waarde: string }; Returns: string }
      weekafsluiting: {
        Args: { p_group_id: string; p_period_start: string }
        Returns: {
          avatar_url: string
          blocked_text: string
          created_at: string
          did_text: string
          display_name: string
          next_text: string
          review_id: string
          user_id: string
        }[]
      }
      weekafsluiting_reacties: {
        Args: {
          p_group_id: string
          p_limit?: number
          p_na_at?: string
          p_na_id?: string
          p_period_start: string
        }
        Returns: {
          author_avatar: string
          author_id: string
          author_name: string
          body: string
          created_at: string
          id: string
          total_replies: number
          week_review_id: string
        }[]
      }
      weekbelofte_begunstigde_bekend: {
        Args: { p_getuige: string; p_groep: string }
        Returns: boolean
      }
      weekdoel_van_een_ander: { Args: { p_weekdoel: string }; Returns: boolean }
      weekdoelen_over: { Args: never; Returns: number }
      weekdoelen_plafond: { Args: never; Returns: number }
      weekdoelstatus_afwijkingen: {
        Args: { p_goal_id?: string }
        Returns: {
          opgeslagen: string
          verwacht: string
          weekly_goal_id: string
        }[]
      }
      weekpas_achteraf_belet: {
        Args: { p_cycle_start_date: string; p_goal_id: string; p_uid: string }
        Returns: string
      }
      weekpas_maximum: { Args: never; Returns: number }
      weekpas_standen: {
        Args: { p_goal_ids?: string[] }
        Returns: {
          goal_id: string
          laatst_verbruikt: string
          maximum: number
          tot_volgende: number
          voltooide_cycli: number
          voorraad: number
        }[]
      }
      weekplan_kandidaten: {
        Args: { p_owner_id: string }
        Returns: {
          eerste_cyclus: string
          goal_id: string
        }[]
      }
      weekplanstap_naar_weekdoel: {
        Args: { p_cycle_start_date: string; p_step_id: string }
        Returns: Json
      }
      weekplanstappen_over: { Args: never; Returns: number }
      weekplanstappen_plafond: { Args: never; Returns: number }
      weekreacties_over: { Args: never; Returns: number }
      weekreacties_plafond: { Args: never; Returns: number }
      weekvloer: {
        Args: { p_completion: string; p_zelf: boolean }
        Returns: {
          referentie: string
          vloer: number
        }[]
      }
      weekvloer_voor_groep: {
        Args: { p_completion: string; p_groep: string; p_zelf: boolean }
        Returns: number
      }
      weergavenaam: { Args: { p_user_id: string }; Returns: string }
      weiger_zoals_de_policy: { Args: { p_tabel: string }; Returns: undefined }
      wikkel_commitments_af: { Args: { p_goal_id: string }; Returns: Json }
      wis_mijn_proefplan: { Args: never; Returns: undefined }
      wis_oude_ai_teksten: { Args: { p_maximum?: number }; Returns: number }
      wis_proefplan: { Args: { p_sleutel: string }; Returns: undefined }
      wis_verlopen_proefplannen: {
        Args: { p_maximum?: number }
        Returns: number
      }
      word_organisatielid: { Args: { p_code: string }; Returns: Json }
      xp_bedrag_badge: { Args: { p_badge: string }; Returns: number }
      xp_drempels: { Args: never; Returns: number[] }
      xp_niveau: { Args: { p_totaal: number }; Returns: number }
      zet_dagzet_voorkeur: { Args: { p_group_id: string }; Returns: Json }
      zet_doelstatus: {
        Args: { p_gearchiveerd: boolean; p_goal_id: string }
        Returns: Json
      }
      zet_groepsgoedkeuring: {
        Args: { p_aan: boolean; p_bevestigd?: boolean; p_group_id: string }
        Returns: Json
      }
      zet_groepsklassement: {
        Args: { p_aan: boolean; p_bevestigd?: boolean; p_group_id: string }
        Returns: Json
      }
      zet_groepsontdekbaarheid: {
        Args: { p_bevestigd?: boolean; p_group_id: string; p_naar: boolean }
        Returns: Json
      }
      zet_groepstoestemming: {
        Args: {
          p_antwoord: string
          p_group_id: string
          p_herkomst?: string
          p_tekstversie: number
        }
        Returns: Json
      }
      zet_groepszichtbaarheid: {
        Args: { p_bevestigd?: boolean; p_group_id: string; p_naar: string }
        Returns: Json
      }
      zet_huddledag: {
        Args: {
          p_bevestigd?: boolean
          p_dag: number
          p_group_id: string
          p_nieuwe_start: string
          p_oude_start: string
        }
        Returns: Json
      }
      zet_organisatielid_uit: {
        Args: { p_organization_id: string; p_user_id: string }
        Returns: Json
      }
      zet_porren_uit: { Args: { p_uit: boolean }; Returns: boolean }
      zet_streefdatum: {
        Args: { p_date: string; p_goal_id: string }
        Returns: Json
      }
      zet_taakzichtbaarheid: {
        Args: { p_group_id: string; p_taak: string }
        Returns: Json
      }
      zet_week_startdag: {
        Args: { p_dag: number; p_nieuwe_start: string; p_oude_start: string }
        Returns: Json
      }
      zet_weekdeling: {
        Args: {
          p_completion_id?: string
          p_foto: boolean
          p_group_id: string
          p_notitie: boolean
          p_weekly_goal_id: string
        }
        Returns: Json
      }
      zet_weekpas_achteraf_in: {
        Args: { p_cycle_start_date: string; p_goal_id: string }
        Returns: Json
      }
      zichtbare_delingen: {
        Args: { p_group_id: string }
        Returns: {
          completion_id: string
          soort: string
          zichtbaar_vanaf: string
        }[]
      }
      zichtbare_reeksen_van_groep: {
        Args: { p_group_id: string }
        Returns: {
          best_streak: number
          current_streak: number
          goal_id: string
          last_cycle_start: string
          user_id: string
        }[]
      }
      zoek_buddies_aan: {
        Args: { p_bevestigd: boolean; p_goal_id: string }
        Returns: Json
      }
      zoek_buddies_uit: { Args: { p_goal_id: string }; Returns: Json }
      zoek_mensen: {
        Args: { p_limit?: number; p_offset?: number; p_term: string }
        Returns: {
          avatar_url: string
          display_name: string
          id: string
        }[]
      }
      zonder_bidi: { Args: { p_ruw: string }; Returns: string }
      zonder_initplan_hijs: { Args: { p_uitdrukking: string }; Returns: string }
      zonder_losse_tags: { Args: { p_ruw: string }; Returns: string }
      zonder_onzichtbaar_middenin: { Args: { p_ruw: string }; Returns: string }
      zonder_onzichtbaar_tussen_letters: {
        Args: { p_ruw: string }
        Returns: string
      }
      zonder_regelovergang: { Args: { p_ruw: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
