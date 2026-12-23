export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      board_columns: {
        Row: {
          board_id: string
          card_limit: number | null
          created_at: string
          id: string
          name: string
          position: string
          type: Database["public"]["Enums"]["column_type"]
        }
        Insert: {
          board_id: string
          card_limit?: number | null
          created_at?: string
          id?: string
          name: string
          position: string
          type: Database["public"]["Enums"]["column_type"]
        }
        Update: {
          board_id?: string
          card_limit?: number | null
          created_at?: string
          id?: string
          name?: string
          position?: string
          type?: Database["public"]["Enums"]["column_type"]
        }
        Relationships: [
          {
            foreignKeyName: "board_columns_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
        ]
      }
      board_invites: {
        Row: {
          board_id: string
          created_at: string
          email: string
          invited_by: string | null
          role: Database["public"]["Enums"]["board_role"]
        }
        Insert: {
          board_id: string
          created_at?: string
          email: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["board_role"]
        }
        Update: {
          board_id?: string
          created_at?: string
          email?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["board_role"]
        }
        Relationships: [
          {
            foreignKeyName: "board_invites_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
        ]
      }
      board_labels: {
        Row: {
          board_id: string
          colour: Database["public"]["Enums"]["board_colour"]
          created_at: string
          id: string
          name: string
        }
        Insert: {
          board_id: string
          colour: Database["public"]["Enums"]["board_colour"]
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          board_id?: string
          colour?: Database["public"]["Enums"]["board_colour"]
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_labels_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
        ]
      }
      board_members: {
        Row: {
          added_by: string | null
          board_id: string
          created_at: string
          role: Database["public"]["Enums"]["board_role"]
          user_id: string
          welcomed_at: string | null
        }
        Insert: {
          added_by?: string | null
          board_id: string
          created_at?: string
          role?: Database["public"]["Enums"]["board_role"]
          user_id: string
          welcomed_at?: string | null
        }
        Update: {
          added_by?: string | null
          board_id?: string
          created_at?: string
          role?: Database["public"]["Enums"]["board_role"]
          user_id?: string
          welcomed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "board_members_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
        ]
      }
      boards: {
        Row: {
          archived_at: string | null
          code: string
          colour: Database["public"]["Enums"]["board_colour"]
          created_at: string
          created_by: string | null
          icon: string | null
          id: string
          last_card_number: number
          name: string
          workspace_id: string
        }
        Insert: {
          archived_at?: string | null
          code: string
          colour: Database["public"]["Enums"]["board_colour"]
          created_at?: string
          created_by?: string | null
          icon?: string | null
          id?: string
          last_card_number?: number
          name: string
          workspace_id: string
        }
        Update: {
          archived_at?: string | null
          code?: string
          colour?: Database["public"]["Enums"]["board_colour"]
          created_at?: string
          created_by?: string | null
          icon?: string | null
          id?: string
          last_card_number?: number
          name?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "boards_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "my_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boards_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      card_checklist_items: {
        Row: {
          board_id: string
          card_id: string
          created_at: string
          done: boolean
          id: string
          position: number
          text: string
        }
        Insert: {
          board_id: string
          card_id: string
          created_at?: string
          done?: boolean
          id?: string
          position: number
          text: string
        }
        Update: {
          board_id?: string
          card_id?: string
          created_at?: string
          done?: boolean
          id?: string
          position?: number
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_checklist_items_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_checklist_items_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      card_comment_mentions: {
        Row: {
          board_id: string
          comment_id: string
          created_at: string
          person_id: string
        }
        Insert: {
          board_id: string
          comment_id: string
          created_at?: string
          person_id: string
        }
        Update: {
          board_id?: string
          comment_id?: string
          created_at?: string
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_comment_mentions_comment_id_board_id_fkey"
            columns: ["comment_id", "board_id"]
            isOneToOne: false
            referencedRelation: "card_comments"
            referencedColumns: ["id", "board_id"]
          },
        ]
      }
      card_comments: {
        Row: {
          author_id: string | null
          board_id: string
          body: string
          card_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          parent_id: string | null
          resolved_at: string | null
          resolved_by: string | null
        }
        Insert: {
          author_id?: string | null
          board_id: string
          body: string
          card_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          parent_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Update: {
          author_id?: string | null
          board_id?: string
          body?: string
          card_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          parent_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "card_comments_card_id_board_id_fkey"
            columns: ["card_id", "board_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "board_id"]
          },
          {
            foreignKeyName: "card_comments_parent_id_card_id_fkey"
            columns: ["parent_id", "card_id"]
            isOneToOne: false
            referencedRelation: "card_comments"
            referencedColumns: ["id", "card_id"]
          },
        ]
      }
      card_files: {
        Row: {
          board_id: string
          card_id: string
          content_type: string
          created_at: string
          id: string
          name: string
          size_bytes: number
          storage_path: string
        }
        Insert: {
          board_id: string
          card_id: string
          content_type?: string
          created_at?: string
          id?: string
          name: string
          size_bytes: number
          storage_path: string
        }
        Update: {
          board_id?: string
          card_id?: string
          content_type?: string
          created_at?: string
          id?: string
          name?: string
          size_bytes?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_files_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_files_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      card_history: {
        Row: {
          actor_id: string | null
          board_id: string
          card_id: string
          event: Database["public"]["Enums"]["card_event"]
          field: string | null
          from_column_id: string | null
          from_column_name: string | null
          from_position: string | null
          happened_at: string
          id: number
          new_value: string | null
          old_value: string | null
          to_column_id: string | null
          to_column_name: string | null
          to_position: string | null
        }
        Insert: {
          actor_id?: string | null
          board_id: string
          card_id: string
          event: Database["public"]["Enums"]["card_event"]
          field?: string | null
          from_column_id?: string | null
          from_column_name?: string | null
          from_position?: string | null
          happened_at?: string
          id?: never
          new_value?: string | null
          old_value?: string | null
          to_column_id?: string | null
          to_column_name?: string | null
          to_position?: string | null
        }
        Update: {
          actor_id?: string | null
          board_id?: string
          card_id?: string
          event?: Database["public"]["Enums"]["card_event"]
          field?: string | null
          from_column_id?: string | null
          from_column_name?: string | null
          from_position?: string | null
          happened_at?: string
          id?: never
          new_value?: string | null
          old_value?: string | null
          to_column_id?: string | null
          to_column_name?: string | null
          to_position?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "card_history_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_history_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_history_from_column_id_fkey"
            columns: ["from_column_id"]
            isOneToOne: false
            referencedRelation: "board_columns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_history_to_column_id_fkey"
            columns: ["to_column_id"]
            isOneToOne: false
            referencedRelation: "board_columns"
            referencedColumns: ["id"]
          },
        ]
      }
      card_labels: {
        Row: {
          board_id: string
          card_id: string
          created_at: string
          label_id: string
        }
        Insert: {
          board_id: string
          card_id: string
          created_at?: string
          label_id: string
        }
        Update: {
          board_id?: string
          card_id?: string
          created_at?: string
          label_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_labels_card_id_board_id_fkey"
            columns: ["card_id", "board_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "board_id"]
          },
          {
            foreignKeyName: "card_labels_label_id_board_id_fkey"
            columns: ["label_id", "board_id"]
            isOneToOne: false
            referencedRelation: "board_labels"
            referencedColumns: ["id", "board_id"]
          },
        ]
      }
      card_links: {
        Row: {
          board_id: string
          card_id: string
          created_at: string
          id: string
          title: string
          url: string
        }
        Insert: {
          board_id: string
          card_id: string
          created_at?: string
          id?: string
          title?: string
          url: string
        }
        Update: {
          board_id?: string
          card_id?: string
          created_at?: string
          id?: string
          title?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_links_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_links_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      cards: {
        Row: {
          archived_at: string | null
          assignee_id: string | null
          blocked_note: string
          board_id: string
          column_id: string
          comes_back_on: string | null
          comes_back_to: string | null
          created_at: string
          created_by: string | null
          description: string
          due_on: string | null
          finished_at: string | null
          first_due_on: string | null
          id: string
          number: number
          position: string
          repeat_days: number | null
          repeats: Database["public"]["Enums"]["card_repeat"] | null
          start_on: string | null
          title: string
          topic_id: string | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          assignee_id?: string | null
          blocked_note?: string
          board_id: string
          column_id: string
          comes_back_on?: string | null
          comes_back_to?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          due_on?: string | null
          finished_at?: string | null
          first_due_on?: string | null
          id?: string
          number: number
          position: string
          repeat_days?: number | null
          repeats?: Database["public"]["Enums"]["card_repeat"] | null
          start_on?: string | null
          title: string
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          assignee_id?: string | null
          blocked_note?: string
          board_id?: string
          column_id?: string
          comes_back_on?: string | null
          comes_back_to?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          due_on?: string | null
          finished_at?: string | null
          first_due_on?: string | null
          id?: string
          number?: number
          position?: string
          repeat_days?: number | null
          repeats?: Database["public"]["Enums"]["card_repeat"] | null
          start_on?: string | null
          title?: string
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cards_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cards_column_id_board_id_fkey"
            columns: ["column_id", "board_id"]
            isOneToOne: false
            referencedRelation: "board_columns"
            referencedColumns: ["id", "board_id"]
          },
          {
            foreignKeyName: "cards_comes_back_to_fkey"
            columns: ["comes_back_to"]
            isOneToOne: false
            referencedRelation: "board_columns"
            referencedColumns: ["id"]
          },
        ]
      }
      day_closings: {
        Row: {
          closed_at: string
          closed_on: string
          feeling: Database["public"]["Enums"]["day_feeling"] | null
          line: string
          user_id: string
        }
        Insert: {
          closed_at?: string
          closed_on: string
          feeling?: Database["public"]["Enums"]["day_feeling"] | null
          line?: string
          user_id: string
        }
        Update: {
          closed_at?: string
          closed_on?: string
          feeling?: Database["public"]["Enums"]["day_feeling"] | null
          line?: string
          user_id?: string
        }
        Relationships: []
      }
      my_day_picks: {
        Row: {
          card_id: string
          created_at: string
          part: Database["public"]["Enums"]["my_day_part"]
          picked_on: string
          user_id: string
        }
        Insert: {
          card_id: string
          created_at?: string
          part?: Database["public"]["Enums"]["my_day_part"]
          picked_on: string
          user_id: string
        }
        Update: {
          card_id?: string
          created_at?: string
          part?: Database["public"]["Enums"]["my_day_part"]
          picked_on?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "my_day_picks_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          board_id: string
          card_id: string
          comment_id: string | null
          created_at: string
          id: number
          kind: Database["public"]["Enums"]["notification_kind"]
          person_id: string
          read_at: string | null
        }
        Insert: {
          actor_id?: string | null
          board_id: string
          card_id: string
          comment_id?: string | null
          created_at?: string
          id?: never
          kind: Database["public"]["Enums"]["notification_kind"]
          person_id: string
          read_at?: string | null
        }
        Update: {
          actor_id?: string | null
          board_id?: string
          card_id?: string
          comment_id?: string | null
          created_at?: string
          id?: never
          kind?: Database["public"]["Enums"]["notification_kind"]
          person_id?: string
          read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_card_id_board_id_fkey"
            columns: ["card_id", "board_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "board_id"]
          },
          {
            foreignKeyName: "notifications_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "card_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      person_settings: {
        Row: {
          nudge_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          nudge_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          nudge_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      workspace_members: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "my_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          time_zone: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          time_zone?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          time_zone?: string
        }
        Relationships: []
      }
    }
    Views: {
      my_workspaces: {
        Row: {
          created_at: string | null
          id: string | null
          my_role: Database["public"]["Enums"]["workspace_role"] | null
          name: string | null
          time_zone: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      add_card_file: {
        Args: { file_name: string; file_path: string; target_card: string }
        Returns: string
      }
      add_card_label: {
        Args: {
          label_name?: string
          target_card: string
          target_label?: string
        }
        Returns: string
      }
      add_card_link: {
        Args: { link_title?: string; link_url: string; target_card: string }
        Returns: string
      }
      add_checklist_item: {
        Args: { item_text: string; target_card: string }
        Returns: string
      }
      add_column: {
        Args: {
          before_column?: string
          column_name: string
          column_type: Database["public"]["Enums"]["column_type"]
          target_board: string
        }
        Returns: string
      }
      add_comment: {
        Args: {
          comment_text: string
          mentioned?: string[]
          reply_to?: string
          target_card: string
        }
        Returns: string
      }
      add_empty_someday_column: {
        Args: { target_card: string }
        Returns: {
          added: boolean
          someday_column: string
        }[]
      }
      add_label: {
        Args: { label_name: string; target_board: string }
        Returns: string
      }
      add_someday_column: {
        Args: { target_card: string }
        Returns: {
          move_id: number
          someday_column: string
        }[]
      }
      archive_board: { Args: { target_board: string }; Returns: undefined }
      archive_card: { Args: { target_card: string }; Returns: undefined }
      board_people: {
        Args: { target_board?: string }
        Returns: {
          added_by_name: string
          board_id: string
          email: string
          is_me: boolean
          joined_at: string
          name: string
          person_id: string
          role: string
          welcome_pending: boolean
        }[]
      }
      bring_back_repeating_cards: {
        Args: { target_board?: string; target_workspace: string }
        Returns: number
      }
      bring_to_today: { Args: { target_card: string }; Returns: undefined }
      cancel_board_invite: {
        Args: { invitee_email: string; target_board: string }
        Returns: undefined
      }
      close_day: {
        Args: {
          choices?: Json
          closing_day: string
          closing_feeling?: Database["public"]["Enums"]["day_feeling"]
          closing_line?: string
        }
        Returns: {
          did_not_fit: string
        }[]
      }
      comments_on_card: {
        Args: { target_card: string }
        Returns: {
          author_id: string
          author_name: string
          body: string
          created_at: string
          edited_at: string
          id: string
          is_deleted: boolean
          is_mine: boolean
          mentions: Json
          parent_id: string
          resolved_at: string
          resolved_by_name: string
        }[]
      }
      create_board: {
        Args: {
          board_icon?: string
          board_name: string
          starting_columns?: Json
          target_workspace: string
        }
        Returns: string
      }
      create_card: {
        Args: { card_title: string; target_column: string }
        Returns: string
      }
      delete_comment: { Args: { target_comment: string }; Returns: undefined }
      dismiss_board_welcome: {
        Args: { target_board: string }
        Returns: undefined
      }
      edit_comment: {
        Args: {
          comment_text: string
          mentioned?: string[]
          target_comment: string
        }
        Returns: undefined
      }
      ensure_my_workspace: { Args: never; Returns: string }
      log_focus: {
        Args: { focus_minutes: number; target_card: string }
        Returns: undefined
      }
      mark_all_notifications_read: {
        Args: { up_to?: number }
        Returns: undefined
      }
      mark_notification_read: {
        Args: { target_notification: number }
        Returns: undefined
      }
      move_card: {
        Args: {
          before_card?: string
          target_card: string
          target_column: string
        }
        Returns: number
      }
      move_column: {
        Args: { before_column?: string; target_column: string }
        Returns: undefined
      }
      my_done_cards: {
        Args: { target_day: string; target_workspace: string }
        Returns: {
          id: string
          title: string
        }[]
      }
      my_notifications: {
        Args: { before_id?: number; how_many?: number }
        Returns: {
          actor_name: string
          board_code: string
          board_colour: Database["public"]["Enums"]["board_colour"]
          board_icon: string
          board_id: string
          board_name: string
          card_archived: boolean
          card_id: string
          card_number: number
          card_title: string
          comment_body: string
          comment_id: string
          created_at: string
          id: number
          kind: Database["public"]["Enums"]["notification_kind"]
          read_at: string
        }[]
      }
      pick_for_my_day: {
        Args: {
          pick_day?: string
          pick_part?: Database["public"]["Enums"]["my_day_part"]
          target_card: string
        }
        Returns: undefined
      }
      remove_card_file: { Args: { target_file: string }; Returns: string }
      remove_card_label: {
        Args: { target_card: string; target_label: string }
        Returns: undefined
      }
      remove_card_link: { Args: { target_link: string }; Returns: undefined }
      remove_checklist_item: {
        Args: { target_item: string }
        Returns: undefined
      }
      remove_column: {
        Args: { move_cards_to?: string; target_column: string }
        Returns: undefined
      }
      remove_empty_someday_column: {
        Args: { target_card: string; target_column: string }
        Returns: undefined
      }
      remove_from_board: {
        Args: { person: string; target_board: string }
        Returns: undefined
      }
      remove_label: { Args: { target_label: string }; Returns: undefined }
      rename_card: {
        Args: { card_title: string; target_card: string }
        Returns: undefined
      }
      reopen_day: { Args: { closing_day: string }; Returns: undefined }
      restore_board: { Args: { target_board: string }; Returns: undefined }
      restore_card: { Args: { target_card: string }; Returns: undefined }
      send_to_someday: {
        Args: { target_card: string }
        Returns: {
          move_id: number
          someday_column: string
        }[]
      }
      set_board_role: {
        Args: {
          new_role: Database["public"]["Enums"]["board_role"]
          person: string
          target_board: string
        }
        Returns: undefined
      }
      set_card_assignee: {
        Args: { person: string; target_card: string }
        Returns: undefined
      }
      set_card_due: {
        Args: { due: string; target_card: string }
        Returns: undefined
      }
      set_card_notes: {
        Args: { notes: string; target_card: string }
        Returns: undefined
      }
      set_card_repeat: {
        Args: {
          days?: number
          rule: Database["public"]["Enums"]["card_repeat"]
          target_card: string
        }
        Returns: undefined
      }
      set_card_start: {
        Args: { start: string; target_card: string }
        Returns: undefined
      }
      set_checklist_item_done: {
        Args: { is_done: boolean; target_item: string }
        Returns: undefined
      }
      set_column_limit: {
        Args: { new_limit?: number; target_column: string }
        Returns: undefined
      }
      set_nudge_time: { Args: { nudge: string }; Returns: undefined }
      set_thread_resolved: {
        Args: { is_resolved: boolean; target_comment: string }
        Returns: undefined
      }
      settle_left_open: {
        Args: { choices?: Json }
        Returns: {
          did_not_fit: string
        }[]
      }
      share_board: {
        Args: {
          invitee_email: string
          invitee_role?: Database["public"]["Enums"]["board_role"]
          target_board: string
        }
        Returns: string
      }
      someday_cards: {
        Args: { how_many?: number; target_workspace: string }
        Returns: {
          arrived_at: string
          board_code: string
          board_colour: Database["public"]["Enums"]["board_colour"]
          board_icon: string
          board_name: string
          id: string
          title: string
          total: number
        }[]
      }
      undo_last_move: {
        Args: { expected_move?: number; target_card: string }
        Returns: undefined
      }
      undo_someday_column: {
        Args: {
          expected_move: number
          target_card: string
          target_column: string
        }
        Returns: undefined
      }
      unpick_from_my_day: { Args: { target_card: string }; Returns: undefined }
      update_board: {
        Args: {
          board_colour?: string
          board_icon?: string
          board_name: string
          target_board: string
        }
        Returns: undefined
      }
      update_column: {
        Args: {
          column_name: string
          column_type: Database["public"]["Enums"]["column_type"]
          target_column: string
        }
        Returns: undefined
      }
      update_label: {
        Args: {
          label_colour: Database["public"]["Enums"]["board_colour"]
          label_name: string
          target_label: string
        }
        Returns: undefined
      }
    }
    Enums: {
      board_colour: "lavender" | "mint" | "peach" | "lime" | "sky" | "rose"
      board_role: "editor" | "viewer"
      card_event:
        | "created"
        | "moved"
        | "move_undone"
        | "field_changed"
        | "archived"
        | "restored"
        | "focused"
      card_repeat: "daily" | "weekdays" | "weekly" | "after"
      column_type: "todo" | "doing" | "waiting" | "done" | "set_aside"
      day_feeling: "calm" | "good" | "tired" | "meh" | "stressed"
      my_day_part: "day" | "evening"
      notification_kind: "assigned" | "mentioned" | "replied" | "commented"
      workspace_role: "admin" | "member"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      board_colour: ["lavender", "mint", "peach", "lime", "sky", "rose"],
      board_role: ["editor", "viewer"],
      card_event: [
        "created",
        "moved",
        "move_undone",
        "field_changed",
        "archived",
        "restored",
        "focused",
      ],
      card_repeat: ["daily", "weekdays", "weekly", "after"],
      column_type: ["todo", "doing", "waiting", "done", "set_aside"],
      day_feeling: ["calm", "good", "tired", "meh", "stressed"],
      my_day_part: ["day", "evening"],
      notification_kind: ["assigned", "mentioned", "replied", "commented"],
      workspace_role: ["admin", "member"],
    },
  },
} as const

