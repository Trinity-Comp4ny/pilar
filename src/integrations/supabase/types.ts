export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      admin_audit_logs: {
        Row: {
          action: string
          actor_email: string
          actor_id: string | null
          actor_role: string
          category: string
          created_at: string
          empresa_id: string | null
          id: string
          ip_address: string | null
          metadata: Json
          target_id: string | null
          target_name: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          actor_email: string
          actor_id?: string | null
          actor_role: string
          category: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json
          target_id?: string | null
          target_name?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_email?: string
          actor_id?: string | null
          actor_role?: string
          category?: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json
          target_id?: string | null
          target_name?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      agenda_eventos_google: {
        Row: {
          atualizado_em: string
          calendario_id: string
          convidados: string[]
          descricao: string | null
          dia_inteiro: boolean
          empresa_id: string
          fim: string
          google_evento_id: string
          id: string
          inicio: string
          lembrete_em: string | null
          lembrete_minutos: number | null
          link_google: string | null
          link_reuniao: string | null
          local: string | null
          pode_editar: boolean
          titulo: string
          usuario_id: string
        }
        Insert: {
          atualizado_em?: string
          calendario_id?: string
          convidados?: string[]
          descricao?: string | null
          dia_inteiro?: boolean
          empresa_id: string
          fim: string
          google_evento_id: string
          id?: string
          inicio: string
          lembrete_em?: string | null
          lembrete_minutos?: number | null
          link_google?: string | null
          link_reuniao?: string | null
          local?: string | null
          pode_editar?: boolean
          titulo: string
          usuario_id: string
        }
        Update: {
          atualizado_em?: string
          calendario_id?: string
          convidados?: string[]
          descricao?: string | null
          dia_inteiro?: boolean
          empresa_id?: string
          fim?: string
          google_evento_id?: string
          id?: string
          inicio?: string
          lembrete_em?: string | null
          lembrete_minutos?: number | null
          link_google?: string | null
          link_reuniao?: string | null
          local?: string | null
          pode_editar?: boolean
          titulo?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_eventos_google_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_actions: {
        Row: {
          args: Json | null
          created_at: string
          id: number
          result: Json | null
          run_id: string
          tool_name: string
        }
        Insert: {
          args?: Json | null
          created_at?: string
          id?: never
          result?: Json | null
          run_id: string
          tool_name: string
        }
        Update: {
          args?: Json | null
          created_at?: string
          id?: never
          result?: Json | null
          run_id?: string
          tool_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_actions_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_cron_heartbeats: {
        Row: {
          agent_type: string
          detail: Json | null
          last_run_at: string
          last_status: string
          updated_at: string
        }
        Insert: {
          agent_type: string
          detail?: Json | null
          last_run_at: string
          last_status: string
          updated_at?: string
        }
        Update: {
          agent_type?: string
          detail?: Json | null
          last_run_at?: string
          last_status?: string
          updated_at?: string
        }
        Relationships: []
      }
      agent_runs: {
        Row: {
          agent_type: string
          confidence: number | null
          created_at: string
          created_by: string | null
          empresa_id: string
          entity_id: string | null
          entity_type: string | null
          error: string | null
          id: string
          idempotency_key: string | null
          input: Json | null
          model: string | null
          prompt_hash: string | null
          release: string | null
          result: Json | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["agent_run_status"]
          tokens_input: number
          tokens_output: number
          updated_at: string
          version: number
        }
        Insert: {
          agent_type: string
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          empresa_id: string
          entity_id?: string | null
          entity_type?: string | null
          error?: string | null
          id?: string
          idempotency_key?: string | null
          input?: Json | null
          model?: string | null
          prompt_hash?: string | null
          release?: string | null
          result?: Json | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["agent_run_status"]
          tokens_input?: number
          tokens_output?: number
          updated_at?: string
          version?: number
        }
        Update: {
          agent_type?: string
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          entity_id?: string | null
          entity_type?: string | null
          error?: string | null
          id?: string
          idempotency_key?: string | null
          input?: Json | null
          model?: string | null
          prompt_hash?: string | null
          release?: string | null
          result?: Json | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["agent_run_status"]
          tokens_input?: number
          tokens_output?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "agent_runs_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      agente_pendencias: {
        Row: {
          acao_sugerida: string | null
          adiada_ate: string | null
          area: string
          chave: string
          dados: Json
          detalhe: string | null
          empresa_id: string
          id: string
          link: string | null
          primeira_deteccao: string
          projeto_id: string | null
          referencia_id: string | null
          referencia_tipo: string | null
          resolvida_em: string | null
          resolvida_motivo: string | null
          severidade: string
          status: string
          tipo: string
          titulo: string
          ultima_deteccao: string
          vence_em: string | null
        }
        Insert: {
          acao_sugerida?: string | null
          adiada_ate?: string | null
          area: string
          chave: string
          dados?: Json
          detalhe?: string | null
          empresa_id: string
          id?: string
          link?: string | null
          primeira_deteccao?: string
          projeto_id?: string | null
          referencia_id?: string | null
          referencia_tipo?: string | null
          resolvida_em?: string | null
          resolvida_motivo?: string | null
          severidade?: string
          status?: string
          tipo: string
          titulo: string
          ultima_deteccao?: string
          vence_em?: string | null
        }
        Update: {
          acao_sugerida?: string | null
          adiada_ate?: string | null
          area?: string
          chave?: string
          dados?: Json
          detalhe?: string | null
          empresa_id?: string
          id?: string
          link?: string | null
          primeira_deteccao?: string
          projeto_id?: string | null
          referencia_id?: string | null
          referencia_tipo?: string | null
          resolvida_em?: string | null
          resolvida_motivo?: string | null
          severidade?: string
          status?: string
          tipo?: string
          titulo?: string
          ultima_deteccao?: string
          vence_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agente_pendencias_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agente_pendencias_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agente_pendencias_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      agente_servicos: {
        Row: {
          alterado_em: string
          alterado_por: string | null
          ativo: boolean
          empresa_id: string
          servico: string
        }
        Insert: {
          alterado_em?: string
          alterado_por?: string | null
          ativo: boolean
          empresa_id: string
          servico: string
        }
        Update: {
          alterado_em?: string
          alterado_por?: string | null
          ativo?: boolean
          empresa_id?: string
          servico?: string
        }
        Relationships: [
          {
            foreignKeyName: "agente_servicos_alterado_por_fkey"
            columns: ["alterado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agente_servicos_alterado_por_fkey"
            columns: ["alterado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "agente_servicos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_model_precos: {
        Row: {
          created_at: string
          modelo: string
          moeda: string
          preco_input_por_milhao: number
          preco_output_por_milhao: number
          vigente_desde: string
        }
        Insert: {
          created_at?: string
          modelo: string
          moeda?: string
          preco_input_por_milhao: number
          preco_output_por_milhao: number
          vigente_desde: string
        }
        Update: {
          created_at?: string
          modelo?: string
          moeda?: string
          preco_input_por_milhao?: number
          preco_output_por_milhao?: number
          vigente_desde?: string
        }
        Relationships: []
      }
      ai_token_ledger: {
        Row: {
          agent_key: string
          agent_run_id: string | null
          created_at: string
          custo_estimado: number | null
          empresa_id: string
          id: string
          idempotency_key: string | null
          model: string | null
          reference_id: string | null
          source: string
          tokens_delta: number
          tokens_input: number
          tokens_output: number
          user_id: string | null
        }
        Insert: {
          agent_key: string
          agent_run_id?: string | null
          created_at?: string
          custo_estimado?: number | null
          empresa_id: string
          id?: string
          idempotency_key?: string | null
          model?: string | null
          reference_id?: string | null
          source: string
          tokens_delta: number
          tokens_input?: number
          tokens_output?: number
          user_id?: string | null
        }
        Update: {
          agent_key?: string
          agent_run_id?: string | null
          created_at?: string
          custo_estimado?: number | null
          empresa_id?: string
          id?: string
          idempotency_key?: string | null
          model?: string | null
          reference_id?: string | null
          source?: string
          tokens_delta?: number
          tokens_input?: number
          tokens_output?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_token_ledger_agent_run_id_fkey"
            columns: ["agent_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_token_ledger_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_token_limite_usuario: {
        Row: {
          created_at: string
          criado_por: string | null
          empresa_id: string
          limite_mensal: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          criado_por?: string | null
          empresa_id: string
          limite_mensal: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          empresa_id?: string
          limite_mensal?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_token_limite_usuario_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_token_saldo: {
        Row: {
          empresa_id: string
          saldo_comprado: number
          saldo_plano: number
          updated_at: string
        }
        Insert: {
          empresa_id: string
          saldo_comprado?: number
          saldo_plano?: number
          updated_at?: string
        }
        Update: {
          empresa_id?: string
          saldo_comprado?: number
          saldo_plano?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_token_saldo_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_token_solicitacao: {
        Row: {
          created_at: string
          empresa_id: string
          id: string
          limite_sugerido: number | null
          mensagem: string | null
          novo_limite: number | null
          resolvido_em: string | null
          resolvido_por: string | null
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          empresa_id: string
          id?: string
          limite_sugerido?: number | null
          mensagem?: string | null
          novo_limite?: number | null
          resolvido_em?: string | null
          resolvido_por?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          id?: string
          limite_sugerido?: number | null
          mensagem?: string | null
          novo_limite?: number | null
          resolvido_em?: string | null
          resolvido_por?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_token_solicitacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage: {
        Row: {
          ano: number
          created_at: string | null
          custo_estimado_total: number | null
          empresa_id: string
          id: string
          limite_requests: number | null
          mes: number
          total_requests: number | null
          total_tokens_entrada: number | null
          total_tokens_saida: number | null
          updated_at: string | null
        }
        Insert: {
          ano: number
          created_at?: string | null
          custo_estimado_total?: number | null
          empresa_id: string
          id?: string
          limite_requests?: number | null
          mes: number
          total_requests?: number | null
          total_tokens_entrada?: number | null
          total_tokens_saida?: number | null
          updated_at?: string | null
        }
        Update: {
          ano?: number
          created_at?: string | null
          custo_estimado_total?: number | null
          empresa_id?: string
          id?: string
          limite_requests?: number | null
          mes?: number
          total_requests?: number | null
          total_tokens_entrada?: number | null
          total_tokens_saida?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_logs: {
        Row: {
          created_at: string | null
          empresa_id: string
          feature_key: string
          id: string
          model: string | null
          tokens_input: number
          tokens_output: number
        }
        Insert: {
          created_at?: string | null
          empresa_id: string
          feature_key: string
          id?: string
          model?: string | null
          tokens_input?: number
          tokens_output?: number
        }
        Update: {
          created_at?: string | null
          empresa_id?: string
          feature_key?: string
          id?: string
          model?: string | null
          tokens_input?: number
          tokens_output?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_logs_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      ajuda_perguntas_sem_resposta: {
        Row: {
          created_at: string
          created_by: string
          empresa_id: string | null
          id: string
          origem: string
          rota: string | null
          texto: string
        }
        Insert: {
          created_at?: string
          created_by?: string
          empresa_id?: string | null
          id?: string
          origem: string
          rota?: string | null
          texto: string
        }
        Update: {
          created_at?: string
          created_by?: string
          empresa_id?: string | null
          id?: string
          origem?: string
          rota?: string | null
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "ajuda_perguntas_sem_resposta_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      alertas: {
        Row: {
          created_at: string | null
          empresa_id: string
          expires_at: string | null
          id: string
          lido: boolean | null
          lido_em: string | null
          lido_por: string | null
          mensagem: string
          referencia_id: string | null
          referencia_tipo: string | null
          severidade: string | null
          tipo: string
          titulo: string
        }
        Insert: {
          created_at?: string | null
          empresa_id: string
          expires_at?: string | null
          id?: string
          lido?: boolean | null
          lido_em?: string | null
          lido_por?: string | null
          mensagem: string
          referencia_id?: string | null
          referencia_tipo?: string | null
          severidade?: string | null
          tipo: string
          titulo: string
        }
        Update: {
          created_at?: string | null
          empresa_id?: string
          expires_at?: string | null
          id?: string
          lido?: boolean | null
          lido_em?: string | null
          lido_por?: string | null
          mensagem?: string
          referencia_id?: string | null
          referencia_tipo?: string | null
          severidade?: string | null
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "alertas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      apontamento_disciplinas: {
        Row: {
          apontamento_id: string
          disciplina_id: string
          empresa_id: string
          respondida_em: string | null
        }
        Insert: {
          apontamento_id: string
          disciplina_id: string
          empresa_id: string
          respondida_em?: string | null
        }
        Update: {
          apontamento_id?: string
          disciplina_id?: string
          empresa_id?: string
          respondida_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "apontamento_disciplinas_apontamento_id_fkey"
            columns: ["apontamento_id"]
            isOneToOne: false
            referencedRelation: "apontamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamento_disciplinas_disciplina_id_fkey"
            columns: ["disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamento_disciplinas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      apontamento_eventos: {
        Row: {
          acao: string
          apontamento_id: string
          autor_id: string | null
          autor_nome: string | null
          comentario: string | null
          criado_em: string
          detalhe: string | null
          empresa_id: string
          id: string
        }
        Insert: {
          acao: string
          apontamento_id: string
          autor_id?: string | null
          autor_nome?: string | null
          comentario?: string | null
          criado_em?: string
          detalhe?: string | null
          empresa_id: string
          id?: string
        }
        Update: {
          acao?: string
          apontamento_id?: string
          autor_id?: string | null
          autor_nome?: string | null
          comentario?: string | null
          criado_em?: string
          detalhe?: string | null
          empresa_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "apontamento_eventos_apontamento_id_fkey"
            columns: ["apontamento_id"]
            isOneToOne: false
            referencedRelation: "apontamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamento_eventos_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamento_eventos_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "apontamento_eventos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      apontamentos: {
        Row: {
          ata_id: string | null
          atualizado_em: string
          categoria: string
          criado_em: string
          criado_por: string | null
          descricao: string | null
          documento_versao_id: string | null
          empresa_id: string
          evidencia: string | null
          id: string
          local: string | null
          mensagem_id: string | null
          numero: number
          prazo: string | null
          prioridade: string
          projeto_id: string
          registro_id: string | null
          resolvido_em: string | null
          responsavel_id: string | null
          situacao: string
          titulo: string
        }
        Insert: {
          ata_id?: string | null
          atualizado_em?: string
          categoria?: string
          criado_em?: string
          criado_por?: string | null
          descricao?: string | null
          documento_versao_id?: string | null
          empresa_id: string
          evidencia?: string | null
          id?: string
          local?: string | null
          mensagem_id?: string | null
          numero: number
          prazo?: string | null
          prioridade?: string
          projeto_id: string
          registro_id?: string | null
          resolvido_em?: string | null
          responsavel_id?: string | null
          situacao?: string
          titulo: string
        }
        Update: {
          ata_id?: string | null
          atualizado_em?: string
          categoria?: string
          criado_em?: string
          criado_por?: string | null
          descricao?: string | null
          documento_versao_id?: string | null
          empresa_id?: string
          evidencia?: string | null
          id?: string
          local?: string | null
          mensagem_id?: string | null
          numero?: number
          prazo?: string | null
          prioridade?: string
          projeto_id?: string
          registro_id?: string | null
          resolvido_em?: string | null
          responsavel_id?: string | null
          situacao?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "apontamentos_ata_id_fkey"
            columns: ["ata_id"]
            isOneToOne: false
            referencedRelation: "projeto_atas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamentos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamentos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "apontamentos_documento_versao_id_fkey"
            columns: ["documento_versao_id"]
            isOneToOne: false
            referencedRelation: "documento_versoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamentos_mensagem_id_fkey"
            columns: ["mensagem_id"]
            isOneToOne: false
            referencedRelation: "portal_mensagens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamentos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamentos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamentos_registro_id_fkey"
            columns: ["registro_id"]
            isOneToOne: false
            referencedRelation: "obra_registro"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamentos_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamentos_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apontamentos_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
        ]
      }
      aprovacoes: {
        Row: {
          aprovador_id: string | null
          created_at: string | null
          created_by: string | null
          deleted_at: string | null
          empresa_id: string
          id: string
          justificativa: string | null
          referencia_id: string
          referencia_tipo: string
          resposta: string | null
          solicitante_id: string | null
          status: string
          tipo: string
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          aprovador_id?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          empresa_id: string
          id?: string
          justificativa?: string | null
          referencia_id: string
          referencia_tipo: string
          resposta?: string | null
          solicitante_id?: string | null
          status?: string
          tipo: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          aprovador_id?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          empresa_id?: string
          id?: string
          justificativa?: string | null
          referencia_id?: string
          referencia_tipo?: string
          resposta?: string | null
          solicitante_id?: string | null
          status?: string
          tipo?: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "aprovacoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          diff: Json | null
          empresa_id: string | null
          id: string
          metadata: Json
          target_id: string | null
          target_table: string | null
        }
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          diff?: Json | null
          empresa_id?: string | null
          id?: string
          metadata?: Json
          target_id?: string | null
          target_table?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          diff?: Json | null
          empresa_id?: string | null
          id?: string
          metadata?: Json
          target_id?: string | null
          target_table?: string | null
        }
        Relationships: []
      }
      audit_logs_archive: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          archived_at: string
          created_at: string
          diff: Json | null
          empresa_id: string | null
          id: string
          ip_address: string | null
          new_data: Json | null
          old_data: Json | null
          target_id: string | null
          target_table: string
        }
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          archived_at?: string
          created_at: string
          diff?: Json | null
          empresa_id?: string | null
          id: string
          ip_address?: string | null
          new_data?: Json | null
          old_data?: Json | null
          target_id?: string | null
          target_table: string
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          archived_at?: string
          created_at?: string
          diff?: Json | null
          empresa_id?: string | null
          id?: string
          ip_address?: string | null
          new_data?: Json | null
          old_data?: Json | null
          target_id?: string | null
          target_table?: string
        }
        Relationships: []
      }
      autodesk_conexoes: {
        Row: {
          empresa_id: string
          expira_em: string
          monitoramento_geracao: string
          tokens: string
          usuario_id: string
        }
        Insert: {
          empresa_id: string
          expira_em: string
          monitoramento_geracao?: string
          tokens: string
          usuario_id: string
        }
        Update: {
          empresa_id?: string
          expira_em?: string
          monitoramento_geracao?: string
          tokens?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "autodesk_conexoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autodesk_conexoes_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autodesk_conexoes_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      autodesk_estados: {
        Row: {
          empresa_id: string
          expira_em: string
          hash: string
          retorno: string
          usuario_id: string
        }
        Insert: {
          empresa_id: string
          expira_em: string
          hash: string
          retorno: string
          usuario_id: string
        }
        Update: {
          empresa_id?: string
          expira_em?: string
          hash?: string
          retorno?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "autodesk_estados_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autodesk_estados_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autodesk_estados_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      autodesk_recursos: {
        Row: {
          id: string
          nome: string
          projeto_externo: string
          projeto_id: string
          recurso_externo: string
          tipo: string
          url: string
          vinculado_ao_projeto: boolean
        }
        Insert: {
          id?: string
          nome: string
          projeto_externo: string
          projeto_id: string
          recurso_externo: string
          tipo: string
          url: string
          vinculado_ao_projeto?: boolean
        }
        Update: {
          id?: string
          nome?: string
          projeto_externo?: string
          projeto_id?: string
          recurso_externo?: string
          tipo?: string
          url?: string
          vinculado_ao_projeto?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "autodesk_recursos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autodesk_recursos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      autodesk_vinculos: {
        Row: {
          disciplina_id: string
          projeto_id: string
          recurso_id: string
        }
        Insert: {
          disciplina_id: string
          projeto_id: string
          recurso_id: string
        }
        Update: {
          disciplina_id?: string
          projeto_id?: string
          recurso_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "autodesk_vinculos_projeto_id_disciplina_id_fkey"
            columns: ["projeto_id", "disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["projeto_id", "id"]
          },
          {
            foreignKeyName: "autodesk_vinculos_projeto_id_recurso_id_fkey"
            columns: ["projeto_id", "recurso_id"]
            isOneToOne: false
            referencedRelation: "autodesk_recursos"
            referencedColumns: ["projeto_id", "id"]
          },
        ]
      }
      campo_accounts: {
        Row: {
          aceite_audio_em: string | null
          ativo: boolean
          convite_expira_em: string | null
          convite_token_hash: string | null
          created_at: string
          created_by: string | null
          email: string | null
          empresa_id: string
          id: string
          login_gerado: boolean
          must_change_senha: boolean
          nome: string
          obra_id: string
          senha_hash: string | null
          token_expira_em: string | null
          token_sessao: string | null
          ultimo_acesso: string | null
          updated_at: string
        }
        Insert: {
          aceite_audio_em?: string | null
          ativo?: boolean
          convite_expira_em?: string | null
          convite_token_hash?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          empresa_id: string
          id?: string
          login_gerado?: boolean
          must_change_senha?: boolean
          nome: string
          obra_id: string
          senha_hash?: string | null
          token_expira_em?: string | null
          token_sessao?: string | null
          ultimo_acesso?: string | null
          updated_at?: string
        }
        Update: {
          aceite_audio_em?: string | null
          ativo?: boolean
          convite_expira_em?: string | null
          convite_token_hash?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          empresa_id?: string
          id?: string
          login_gerado?: boolean
          must_change_senha?: boolean
          nome?: string
          obra_id?: string
          senha_hash?: string | null
          token_expira_em?: string | null
          token_sessao?: string | null
          ultimo_acesso?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campo_accounts_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campo_accounts_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      cartoes: {
        Row: {
          conta_pagamento_id: string | null
          cor: string | null
          created_at: string | null
          deleted_at: string | null
          dia_fechamento: number | null
          dia_vencimento: number | null
          empresa_id: string
          id: string
          limite: number
          nome: string
          tipo: string
          updated_at: string | null
          usado: number | null
        }
        Insert: {
          conta_pagamento_id?: string | null
          cor?: string | null
          created_at?: string | null
          deleted_at?: string | null
          dia_fechamento?: number | null
          dia_vencimento?: number | null
          empresa_id: string
          id?: string
          limite: number
          nome: string
          tipo?: string
          updated_at?: string | null
          usado?: number | null
        }
        Update: {
          conta_pagamento_id?: string | null
          cor?: string | null
          created_at?: string | null
          deleted_at?: string | null
          dia_fechamento?: number | null
          dia_vencimento?: number | null
          empresa_id?: string
          id?: string
          limite?: number
          nome?: string
          tipo?: string
          updated_at?: string | null
          usado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cartoes_conta_pagamento_id_fkey"
            columns: ["conta_pagamento_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cartoes_conta_pagamento_id_fkey"
            columns: ["conta_pagamento_id"]
            isOneToOne: false
            referencedRelation: "view_financas_resumo"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "cartoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      categorias_financeiras: {
        Row: {
          created_at: string | null
          deleted_at: string | null
          empresa_id: string
          id: string
          nome: string
          tipo: Database["public"]["Enums"]["tipo_categoria"]
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          deleted_at?: string | null
          empresa_id: string
          id?: string
          nome: string
          tipo: Database["public"]["Enums"]["tipo_categoria"]
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          deleted_at?: string | null
          empresa_id?: string
          id?: string
          nome?: string
          tipo?: Database["public"]["Enums"]["tipo_categoria"]
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "categorias_financeiras_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      centros_custo: {
        Row: {
          ativo: boolean
          codigo: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          descricao: string | null
          empresa_id: string
          id: string
          nome: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          ativo?: boolean
          codigo?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          empresa_id: string
          id?: string
          nome: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ativo?: boolean
          codigo?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          empresa_id?: string
          id?: string
          nome?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "centros_custo_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          meta: Json
          role: string
          session_id: string
          tokens_input: number
          tokens_output: number
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          meta?: Json
          role: string
          session_id: string
          tokens_input?: number
          tokens_output?: number
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          meta?: Json
          role?: string
          session_id?: string
          tokens_input?: number
          tokens_output?: number
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_sessions: {
        Row: {
          created_at: string
          empresa_id: string
          fixada_em: string | null
          id: string
          titulo: string | null
          ultima_mensagem_em: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          empresa_id: string
          fixada_em?: string | null
          id?: string
          titulo?: string | null
          ultima_mensagem_em?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          fixada_em?: string | null
          id?: string
          titulo?: string | null
          ultima_mensagem_em?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_sessions_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      cliente_portal_accounts: {
        Row: {
          ativo: boolean | null
          cliente_id: string
          convite_expira_em: string | null
          convite_token_hash: string | null
          created_at: string | null
          created_by: string | null
          email: string | null
          empresa_id: string
          id: string
          must_change_password: boolean
          nome: string
          senha_hash: string | null
          token_expira_em: string | null
          token_sessao: string | null
          ultimo_acesso: string | null
          updated_at: string | null
        }
        Insert: {
          ativo?: boolean | null
          cliente_id: string
          convite_expira_em?: string | null
          convite_token_hash?: string | null
          created_at?: string | null
          created_by?: string | null
          email?: string | null
          empresa_id: string
          id?: string
          must_change_password?: boolean
          nome: string
          senha_hash?: string | null
          token_expira_em?: string | null
          token_sessao?: string | null
          ultimo_acesso?: string | null
          updated_at?: string | null
        }
        Update: {
          ativo?: boolean | null
          cliente_id?: string
          convite_expira_em?: string | null
          convite_token_hash?: string | null
          created_at?: string | null
          created_by?: string | null
          email?: string | null
          empresa_id?: string
          id?: string
          must_change_password?: boolean
          nome?: string
          senha_hash?: string | null
          token_expira_em?: string | null
          token_sessao?: string | null
          ultimo_acesso?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cliente_portal_accounts_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cliente_portal_accounts_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      clientes: {
        Row: {
          chaves_pix: Json | null
          contas_bancarias: Json | null
          contato: string | null
          contatos: Json
          cpf_cnpj: string | null
          created_at: string | null
          created_by: string | null
          deleted_at: string | null
          email: string | null
          empresa_id: string
          endereco: string | null
          id: string
          nome: string
          origem: string | null
          sobrenome: string | null
          tipo_nf: string | null
          tipo_pessoa: string | null
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          chaves_pix?: Json | null
          contas_bancarias?: Json | null
          contato?: string | null
          contatos?: Json
          cpf_cnpj?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          email?: string | null
          empresa_id: string
          endereco?: string | null
          id?: string
          nome: string
          origem?: string | null
          sobrenome?: string | null
          tipo_nf?: string | null
          tipo_pessoa?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          chaves_pix?: Json | null
          contas_bancarias?: Json | null
          contato?: string | null
          contatos?: Json
          cpf_cnpj?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          email?: string | null
          empresa_id?: string
          endereco?: string | null
          id?: string
          nome?: string
          origem?: string | null
          sobrenome?: string | null
          tipo_nf?: string | null
          tipo_pessoa?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clientes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      cobrancas: {
        Row: {
          abertura: string
          assunto: string
          automatica: boolean
          criada_em: string
          decidida_em: string | null
          decidida_por: string | null
          destinatario_email: string
          empresa_id: string
          etapa: number
          fatos: Json
          id: string
          receita_id: string
          status: string
        }
        Insert: {
          abertura: string
          assunto: string
          automatica?: boolean
          criada_em?: string
          decidida_em?: string | null
          decidida_por?: string | null
          destinatario_email: string
          empresa_id: string
          etapa: number
          fatos?: Json
          id?: string
          receita_id: string
          status?: string
        }
        Update: {
          abertura?: string
          assunto?: string
          automatica?: boolean
          criada_em?: string
          decidida_em?: string | null
          decidida_por?: string | null
          destinatario_email?: string
          empresa_id?: string
          etapa?: number
          fatos?: Json
          id?: string
          receita_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "cobrancas_decidida_por_fkey"
            columns: ["decidida_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cobrancas_decidida_por_fkey"
            columns: ["decidida_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "cobrancas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cobrancas_receita_id_fkey"
            columns: ["receita_id"]
            isOneToOne: false
            referencedRelation: "receitas"
            referencedColumns: ["id"]
          },
        ]
      }
      compromisso: {
        Row: {
          created_at: string
          descricao: string
          id: string
          para: string | null
          prazo: string | null
          prometido_por: string
          reuniao_id: string
          status: string
        }
        Insert: {
          created_at?: string
          descricao: string
          id?: string
          para?: string | null
          prazo?: string | null
          prometido_por: string
          reuniao_id: string
          status?: string
        }
        Update: {
          created_at?: string
          descricao?: string
          id?: string
          para?: string | null
          prazo?: string | null
          prometido_por?: string
          reuniao_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "compromisso_reuniao_id_fkey"
            columns: ["reuniao_id"]
            isOneToOne: false
            referencedRelation: "reuniao"
            referencedColumns: ["id"]
          },
        ]
      }
      consentimentos_cobranca: {
        Row: {
          created_at: string
          empresa_id: string
          id: string
          plan_id: string
          primeira_cobranca_em: string
          texto_versao: string
          user_id: string
          valor: number
        }
        Insert: {
          created_at?: string
          empresa_id: string
          id?: string
          plan_id: string
          primeira_cobranca_em: string
          texto_versao: string
          user_id: string
          valor: number
        }
        Update: {
          created_at?: string
          empresa_id?: string
          id?: string
          plan_id?: string
          primeira_cobranca_em?: string
          texto_versao?: string
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "consentimentos_cobranca_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consentimentos_cobranca_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "pilar_subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      contas: {
        Row: {
          banco: string
          chave_pix: string | null
          cor: string | null
          created_at: string | null
          deleted_at: string | null
          empresa_id: string
          id: string
          nome: string
          saldo_atual: number | null
          saldo_inicial: number | null
          tipo_chave_pix: string | null
          updated_at: string | null
        }
        Insert: {
          banco: string
          chave_pix?: string | null
          cor?: string | null
          created_at?: string | null
          deleted_at?: string | null
          empresa_id: string
          id?: string
          nome: string
          saldo_atual?: number | null
          saldo_inicial?: number | null
          tipo_chave_pix?: string | null
          updated_at?: string | null
        }
        Update: {
          banco?: string
          chave_pix?: string | null
          cor?: string | null
          created_at?: string | null
          deleted_at?: string | null
          empresa_id?: string
          id?: string
          nome?: string
          saldo_atual?: number | null
          saldo_inicial?: number | null
          tipo_chave_pix?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      convites: {
        Row: {
          cargo: Database["public"]["Enums"]["user_role"]
          created_at: string
          criado_por: string | null
          email: string
          empresa_id: string
          expira_em: string
          id: string
          nome: string | null
          pessoa_id: string | null
          token: string | null
          token_hash: string | null
          usado_em: string | null
        }
        Insert: {
          cargo?: Database["public"]["Enums"]["user_role"]
          created_at?: string
          criado_por?: string | null
          email: string
          empresa_id: string
          expira_em?: string
          id?: string
          nome?: string | null
          pessoa_id?: string | null
          token?: string | null
          token_hash?: string | null
          usado_em?: string | null
        }
        Update: {
          cargo?: Database["public"]["Enums"]["user_role"]
          created_at?: string
          criado_por?: string | null
          email?: string
          empresa_id?: string
          expira_em?: string
          id?: string
          nome?: string | null
          pessoa_id?: string | null
          token?: string | null
          token_hash?: string | null
          usado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "convites_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "convites_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "convites_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "convites_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
        ]
      }
      cookie_consents: {
        Row: {
          analytics: boolean
          created_at: string
          id: string
          source: string
          user_id: string
        }
        Insert: {
          analytics: boolean
          created_at?: string
          id?: string
          source: string
          user_id: string
        }
        Update: {
          analytics?: boolean
          created_at?: string
          id?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      critical_alerts: {
        Row: {
          actor_email: string | null
          actor_id: string | null
          alert_type: string
          created_at: string
          empresa_id: string | null
          id: string
          message: string
          metadata: Json | null
          notified: boolean | null
          severity: string
          target_id: string | null
          target_table: string | null
        }
        Insert: {
          actor_email?: string | null
          actor_id?: string | null
          alert_type: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          message: string
          metadata?: Json | null
          notified?: boolean | null
          severity: string
          target_id?: string | null
          target_table?: string | null
        }
        Update: {
          actor_email?: string | null
          actor_id?: string | null
          alert_type?: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          message?: string
          metadata?: Json | null
          notified?: boolean | null
          severity?: string
          target_id?: string | null
          target_table?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "critical_alerts_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      cub_valores: {
        Row: {
          created_at: string
          fonte: string
          id: string
          importado_por: string | null
          mes_base: string
          padrao: string
          regime: string
          subtipo: string
          uf: string
          valor_m2: number
        }
        Insert: {
          created_at?: string
          fonte: string
          id?: string
          importado_por?: string | null
          mes_base: string
          padrao: string
          regime?: string
          subtipo: string
          uf: string
          valor_m2: number
        }
        Update: {
          created_at?: string
          fonte?: string
          id?: string
          importado_por?: string | null
          mes_base?: string
          padrao?: string
          regime?: string
          subtipo?: string
          uf?: string
          valor_m2?: number
        }
        Relationships: []
      }
      data_deletion_requests: {
        Row: {
          empresa_id: string | null
          id: string
          motivo: string | null
          notes: string | null
          notified_at: string | null
          processed_at: string | null
          processed_by: string | null
          requested_at: string
          status: string
          user_id: string
        }
        Insert: {
          empresa_id?: string | null
          id?: string
          motivo?: string | null
          notes?: string | null
          notified_at?: string | null
          processed_at?: string | null
          processed_by?: string | null
          requested_at?: string
          status?: string
          user_id: string
        }
        Update: {
          empresa_id?: string | null
          id?: string
          motivo?: string | null
          notes?: string | null
          notified_at?: string | null
          processed_at?: string | null
          processed_by?: string | null
          requested_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_deletion_requests_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      data_export_requests: {
        Row: {
          completed_at: string | null
          created_at: string
          download_url: string | null
          empresa_id: string | null
          expires_at: string | null
          id: string
          requested_at: string
          status: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          download_url?: string | null
          empresa_id?: string | null
          expires_at?: string | null
          id?: string
          requested_at?: string
          status?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          download_url?: string | null
          empresa_id?: string | null
          expires_at?: string | null
          id?: string
          requested_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_export_requests_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_interesses: {
        Row: {
          canal: string
          created_at: string
          id: string
          origem: Json
          pagina: string | null
        }
        Insert: {
          canal: string
          created_at?: string
          id?: string
          origem?: Json
          pagina?: string | null
        }
        Update: {
          canal?: string
          created_at?: string
          id?: string
          origem?: Json
          pagina?: string | null
        }
        Relationships: []
      }
      despesas: {
        Row: {
          baixa_de_id: string | null
          cartao_id: string | null
          categoria_id: string | null
          centro_custo_id: string | null
          conta_id: string | null
          created_at: string | null
          created_by: string | null
          data_competencia: string | null
          data_pagamento: string | null
          data_vencimento: string | null
          deleted_at: string | null
          desconto: number
          descricao: string
          despesa_pai_id: string | null
          empresa_id: string
          fatura_id: string | null
          forma_pagamento: string | null
          fornecedor_id: string | null
          grupo_parcela: string | null
          id: string
          import_batch_id: string | null
          import_line_hash: string | null
          is_fatura_payment: boolean
          juros: number
          multa: number
          nota_fiscal: string | null
          observacao: string | null
          parcela_numero: number | null
          parcela_total: number | null
          periodicidade: string | null
          projeto_id: string | null
          recorrente: boolean | null
          status: Database["public"]["Enums"]["status_financeiro"] | null
          tags: string[] | null
          taxa_de_receita_id: string | null
          updated_at: string | null
          updated_by: string | null
          valor: number
          valor_original: number | null
        }
        Insert: {
          baixa_de_id?: string | null
          cartao_id?: string | null
          categoria_id?: string | null
          centro_custo_id?: string | null
          conta_id?: string | null
          created_at?: string | null
          created_by?: string | null
          data_competencia?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          deleted_at?: string | null
          desconto?: number
          descricao: string
          despesa_pai_id?: string | null
          empresa_id: string
          fatura_id?: string | null
          forma_pagamento?: string | null
          fornecedor_id?: string | null
          grupo_parcela?: string | null
          id?: string
          import_batch_id?: string | null
          import_line_hash?: string | null
          is_fatura_payment?: boolean
          juros?: number
          multa?: number
          nota_fiscal?: string | null
          observacao?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          periodicidade?: string | null
          projeto_id?: string | null
          recorrente?: boolean | null
          status?: Database["public"]["Enums"]["status_financeiro"] | null
          tags?: string[] | null
          taxa_de_receita_id?: string | null
          updated_at?: string | null
          updated_by?: string | null
          valor: number
          valor_original?: number | null
        }
        Update: {
          baixa_de_id?: string | null
          cartao_id?: string | null
          categoria_id?: string | null
          centro_custo_id?: string | null
          conta_id?: string | null
          created_at?: string | null
          created_by?: string | null
          data_competencia?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          deleted_at?: string | null
          desconto?: number
          descricao?: string
          despesa_pai_id?: string | null
          empresa_id?: string
          fatura_id?: string | null
          forma_pagamento?: string | null
          fornecedor_id?: string | null
          grupo_parcela?: string | null
          id?: string
          import_batch_id?: string | null
          import_line_hash?: string | null
          is_fatura_payment?: boolean
          juros?: number
          multa?: number
          nota_fiscal?: string | null
          observacao?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          periodicidade?: string | null
          projeto_id?: string | null
          recorrente?: boolean | null
          status?: Database["public"]["Enums"]["status_financeiro"] | null
          tags?: string[] | null
          taxa_de_receita_id?: string | null
          updated_at?: string | null
          updated_by?: string | null
          valor?: number
          valor_original?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "despesas_baixa_de_id_fkey"
            columns: ["baixa_de_id"]
            isOneToOne: false
            referencedRelation: "despesas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_cartao_id_fkey"
            columns: ["cartao_id"]
            isOneToOne: false
            referencedRelation: "cartoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_cartao_id_fkey"
            columns: ["cartao_id"]
            isOneToOne: false
            referencedRelation: "view_cartao_resumo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_centro_custo_id_fkey"
            columns: ["centro_custo_id"]
            isOneToOne: false
            referencedRelation: "centros_custo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "view_financas_resumo"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "despesas_despesa_pai_id_fkey"
            columns: ["despesa_pai_id"]
            isOneToOne: false
            referencedRelation: "despesas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_taxa_de_receita_id_fkey"
            columns: ["taxa_de_receita_id"]
            isOneToOne: false
            referencedRelation: "receitas"
            referencedColumns: ["id"]
          },
        ]
      }
      disciplina_confirmacoes: {
        Row: {
          disciplina_id: string
          empresa_id: string
          encerrado_em: string | null
          evidencia: Json
          id: string
          motivo: string | null
          observacao: string | null
          origem: string
          pedido_a: string | null
          pedido_em: string
          pedido_por: string | null
          previsao: string | null
          previsao_anterior: string | null
          previsao_aplicada_em: string | null
          projeto_id: string
          respondido_em: string | null
          respondido_por: string | null
          resposta: string | null
          status_anterior: string | null
        }
        Insert: {
          disciplina_id: string
          empresa_id: string
          encerrado_em?: string | null
          evidencia?: Json
          id?: string
          motivo?: string | null
          observacao?: string | null
          origem: string
          pedido_a?: string | null
          pedido_em?: string
          pedido_por?: string | null
          previsao?: string | null
          previsao_anterior?: string | null
          previsao_aplicada_em?: string | null
          projeto_id: string
          respondido_em?: string | null
          respondido_por?: string | null
          resposta?: string | null
          status_anterior?: string | null
        }
        Update: {
          disciplina_id?: string
          empresa_id?: string
          encerrado_em?: string | null
          evidencia?: Json
          id?: string
          motivo?: string | null
          observacao?: string | null
          origem?: string
          pedido_a?: string | null
          pedido_em?: string
          pedido_por?: string | null
          previsao?: string | null
          previsao_anterior?: string | null
          previsao_aplicada_em?: string | null
          projeto_id?: string
          respondido_em?: string | null
          respondido_por?: string | null
          resposta?: string | null
          status_anterior?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "disciplina_confirmacoes_disciplina_id_fkey"
            columns: ["disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplina_confirmacoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplina_confirmacoes_pedido_a_fkey"
            columns: ["pedido_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplina_confirmacoes_pedido_a_fkey"
            columns: ["pedido_a"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "disciplina_confirmacoes_pedido_por_fkey"
            columns: ["pedido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplina_confirmacoes_pedido_por_fkey"
            columns: ["pedido_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "disciplina_confirmacoes_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplina_confirmacoes_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplina_confirmacoes_respondido_por_fkey"
            columns: ["respondido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplina_confirmacoes_respondido_por_fkey"
            columns: ["respondido_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      disciplinas: {
        Row: {
          created_at: string
          empresa_id: string | null
          id: string
          nome: string
        }
        Insert: {
          created_at?: string
          empresa_id?: string | null
          id?: string
          nome: string
        }
        Update: {
          created_at?: string
          empresa_id?: string | null
          id?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "disciplinas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      documento_versoes: {
        Row: {
          criada_em: string
          decidida_em: string | null
          decidida_por: string | null
          decidida_por_nome: string | null
          descricao: string | null
          documento_id: string
          empresa_id: string
          enviada_por: string | null
          enviada_por_nome: string | null
          id: string
          motivo: string | null
          revisao: string
          situacao: string
          url: string
        }
        Insert: {
          criada_em?: string
          decidida_em?: string | null
          decidida_por?: string | null
          decidida_por_nome?: string | null
          descricao?: string | null
          documento_id: string
          empresa_id: string
          enviada_por?: string | null
          enviada_por_nome?: string | null
          id?: string
          motivo?: string | null
          revisao: string
          situacao?: string
          url: string
        }
        Update: {
          criada_em?: string
          decidida_em?: string | null
          decidida_por?: string | null
          decidida_por_nome?: string | null
          descricao?: string | null
          documento_id?: string
          empresa_id?: string
          enviada_por?: string | null
          enviada_por_nome?: string | null
          id?: string
          motivo?: string | null
          revisao?: string
          situacao?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "documento_versoes_decidida_por_fkey"
            columns: ["decidida_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documento_versoes_decidida_por_fkey"
            columns: ["decidida_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "documento_versoes_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "documentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documento_versoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documento_versoes_enviada_por_fkey"
            columns: ["enviada_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documento_versoes_enviada_por_fkey"
            columns: ["enviada_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      documentos: {
        Row: {
          codigo: string
          criado_em: string
          disciplina_id: string | null
          empresa_id: string
          id: string
          para_cliente: boolean
          projeto_id: string
          titulo: string
        }
        Insert: {
          codigo: string
          criado_em?: string
          disciplina_id?: string | null
          empresa_id: string
          id?: string
          para_cliente?: boolean
          projeto_id: string
          titulo: string
        }
        Update: {
          codigo?: string
          criado_em?: string
          disciplina_id?: string | null
          empresa_id?: string
          id?: string
          para_cliente?: boolean
          projeto_id?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "documentos_disciplina_id_fkey"
            columns: ["disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      drive_pastas: {
        Row: {
          created_at: string
          created_by: string | null
          empresa_id: string
          id: string
          nome: string
          para_cliente: boolean
          pasta_id: string
          pasta_pai_id: string | null
          projeto_disciplina_id: string | null
          projeto_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          empresa_id: string
          id?: string
          nome: string
          para_cliente?: boolean
          pasta_id: string
          pasta_pai_id?: string | null
          projeto_disciplina_id?: string | null
          projeto_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          id?: string
          nome?: string
          para_cliente?: boolean
          pasta_id?: string
          pasta_pai_id?: string | null
          projeto_disciplina_id?: string | null
          projeto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "drive_pastas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drive_pastas_projeto_disciplina_id_fkey"
            columns: ["projeto_disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drive_pastas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drive_pastas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      email_dominios_bloqueados: {
        Row: {
          created_at: string
          dominio: string
          motivo: string | null
        }
        Insert: {
          created_at?: string
          dominio: string
          motivo?: string | null
        }
        Update: {
          created_at?: string
          dominio?: string
          motivo?: string | null
        }
        Relationships: []
      }
      email_envios: {
        Row: {
          assunto: string
          classe: string
          created_at: string
          destinatario: string
          empresa_id: string | null
          erro: string | null
          id: string
          idempotency_key: string | null
          referencia_id: string | null
          referencia_tipo: string | null
          resend_id: string | null
          status: string
          tipo: string
          updated_at: string
        }
        Insert: {
          assunto: string
          classe: string
          created_at?: string
          destinatario: string
          empresa_id?: string | null
          erro?: string | null
          id?: string
          idempotency_key?: string | null
          referencia_id?: string | null
          referencia_tipo?: string | null
          resend_id?: string | null
          status: string
          tipo: string
          updated_at?: string
        }
        Update: {
          assunto?: string
          classe?: string
          created_at?: string
          destinatario?: string
          empresa_id?: string | null
          erro?: string | null
          id?: string
          idempotency_key?: string | null
          referencia_id?: string | null
          referencia_tipo?: string | null
          resend_id?: string | null
          status?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_envios_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      email_supressoes: {
        Row: {
          created_at: string
          detalhe: string | null
          email: string
          motivo: string
        }
        Insert: {
          created_at?: string
          detalhe?: string | null
          email: string
          motivo: string
        }
        Update: {
          created_at?: string
          detalhe?: string | null
          email?: string
          motivo?: string
        }
        Relationships: []
      }
      empresa_config_comercial: {
        Row: {
          aliquota_imposto_pct: number
          empresa_id: string
          margem_alvo_pct: number
          margem_minima_pct: number
          meios_recebimento: Json
          updated_at: string
        }
        Insert: {
          aliquota_imposto_pct?: number
          empresa_id: string
          margem_alvo_pct?: number
          margem_minima_pct?: number
          meios_recebimento?: Json
          updated_at?: string
        }
        Update: {
          aliquota_imposto_pct?: number
          empresa_id?: string
          margem_alvo_pct?: number
          margem_minima_pct?: number
          meios_recebimento?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "empresa_config_comercial_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresa_owners_pending: {
        Row: {
          company_name: string
          created_at: string
          criado_por: string | null
          email: string
          expira_em: string
          id: string
          nome: string | null
          token: string | null
          token_hash: string | null
          usado_em: string | null
        }
        Insert: {
          company_name: string
          created_at?: string
          criado_por?: string | null
          email: string
          expira_em?: string
          id?: string
          nome?: string | null
          token?: string | null
          token_hash?: string | null
          usado_em?: string | null
        }
        Update: {
          company_name?: string
          created_at?: string
          criado_por?: string | null
          email?: string
          expira_em?: string
          id?: string
          nome?: string | null
          token?: string | null
          token_hash?: string | null
          usado_em?: string | null
        }
        Relationships: []
      }
      empresas: {
        Row: {
          cep: string | null
          cidade: string | null
          cnae_principal: string | null
          cnpj: string | null
          como_conheceu: string | null
          contato: string | null
          created_at: string | null
          created_by: string | null
          deleted_at: string | null
          disciplinas: string[] | null
          documento_tipo: string | null
          documento_verificacao: string | null
          documento_verificado_em: string | null
          email: string | null
          endereco: string | null
          estado: string | null
          features: Json
          id: string
          interna: boolean
          leitura_desde: string | null
          logo_url: string | null
          max_projetos_override: number | null
          max_usuarios_override: number | null
          modulos_ocultos: string[]
          nivel_override: string | null
          nivel_override_em: string | null
          nivel_override_motivo: string | null
          nivel_override_por: string | null
          nome: string
          objetivo_inicial: string | null
          onboarding_completed: boolean | null
          origem: string | null
          owner_id: string | null
          pix_chave: string | null
          pix_instrucoes: string | null
          porte: string | null
          preservar_dados: boolean
          preservar_dados_em: string | null
          preservar_dados_motivo: string | null
          preservar_dados_por: string | null
          razao_social: string | null
          retencao_aviso_60d_sent_at: string | null
          retencao_aviso_85d_sent_at: string | null
          site: string | null
          situacao_cadastral: string | null
          status: Database["public"]["Enums"]["status_empresa"] | null
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          cep?: string | null
          cidade?: string | null
          cnae_principal?: string | null
          cnpj?: string | null
          como_conheceu?: string | null
          contato?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          disciplinas?: string[] | null
          documento_tipo?: string | null
          documento_verificacao?: string | null
          documento_verificado_em?: string | null
          email?: string | null
          endereco?: string | null
          estado?: string | null
          features?: Json
          id?: string
          interna?: boolean
          leitura_desde?: string | null
          logo_url?: string | null
          max_projetos_override?: number | null
          max_usuarios_override?: number | null
          modulos_ocultos?: string[]
          nivel_override?: string | null
          nivel_override_em?: string | null
          nivel_override_motivo?: string | null
          nivel_override_por?: string | null
          nome: string
          objetivo_inicial?: string | null
          onboarding_completed?: boolean | null
          origem?: string | null
          owner_id?: string | null
          pix_chave?: string | null
          pix_instrucoes?: string | null
          porte?: string | null
          preservar_dados?: boolean
          preservar_dados_em?: string | null
          preservar_dados_motivo?: string | null
          preservar_dados_por?: string | null
          razao_social?: string | null
          retencao_aviso_60d_sent_at?: string | null
          retencao_aviso_85d_sent_at?: string | null
          site?: string | null
          situacao_cadastral?: string | null
          status?: Database["public"]["Enums"]["status_empresa"] | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          cep?: string | null
          cidade?: string | null
          cnae_principal?: string | null
          cnpj?: string | null
          como_conheceu?: string | null
          contato?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          disciplinas?: string[] | null
          documento_tipo?: string | null
          documento_verificacao?: string | null
          documento_verificado_em?: string | null
          email?: string | null
          endereco?: string | null
          estado?: string | null
          features?: Json
          id?: string
          interna?: boolean
          leitura_desde?: string | null
          logo_url?: string | null
          max_projetos_override?: number | null
          max_usuarios_override?: number | null
          modulos_ocultos?: string[]
          nivel_override?: string | null
          nivel_override_em?: string | null
          nivel_override_motivo?: string | null
          nivel_override_por?: string | null
          nome?: string
          objetivo_inicial?: string | null
          onboarding_completed?: boolean | null
          origem?: string | null
          owner_id?: string | null
          pix_chave?: string | null
          pix_instrucoes?: string | null
          porte?: string | null
          preservar_dados?: boolean
          preservar_dados_em?: string | null
          preservar_dados_motivo?: string | null
          preservar_dados_por?: string | null
          razao_social?: string | null
          retencao_aviso_60d_sent_at?: string | null
          retencao_aviso_85d_sent_at?: string | null
          site?: string | null
          situacao_cadastral?: string | null
          status?: Database["public"]["Enums"]["status_empresa"] | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
      escopo_historico: {
        Row: {
          acao: string
          created_at: string | null
          detalhes: Json | null
          escopo_id: string
          id: string
          usuario_id: string | null
          usuario_nome: string | null
        }
        Insert: {
          acao: string
          created_at?: string | null
          detalhes?: Json | null
          escopo_id: string
          id?: string
          usuario_id?: string | null
          usuario_nome?: string | null
        }
        Update: {
          acao?: string
          created_at?: string | null
          detalhes?: Json | null
          escopo_id?: string
          id?: string
          usuario_id?: string | null
          usuario_nome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "escopo_historico_escopo_id_fkey"
            columns: ["escopo_id"]
            isOneToOne: false
            referencedRelation: "escopos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escopo_historico_escopo_id_fkey"
            columns: ["escopo_id"]
            isOneToOne: false
            referencedRelation: "escopos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      escopo_itens: {
        Row: {
          created_at: string | null
          custo: number | null
          descricao: string
          disciplina: string | null
          escopo_id: string
          horas: number | null
          id: string
        }
        Insert: {
          created_at?: string | null
          custo?: number | null
          descricao: string
          disciplina?: string | null
          escopo_id: string
          horas?: number | null
          id?: string
        }
        Update: {
          created_at?: string | null
          custo?: number | null
          descricao?: string
          disciplina?: string | null
          escopo_id?: string
          horas?: number | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "escopo_itens_escopo_id_fkey"
            columns: ["escopo_id"]
            isOneToOne: false
            referencedRelation: "escopos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escopo_itens_escopo_id_fkey"
            columns: ["escopo_id"]
            isOneToOne: false
            referencedRelation: "escopos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      escopos: {
        Row: {
          adiado_ate: string | null
          aprovado_em: string | null
          aprovado_por: string | null
          created_at: string | null
          created_by: string | null
          custo_estimado: number | null
          deleted_at: string | null
          descricao: string
          descricao_cliente: string | null
          empresa_id: string
          enviado_cliente_em: string | null
          horas_estimadas: number | null
          id: string
          impacto_prazo_dias: number | null
          justificativa: string | null
          motivo_cliente: string | null
          origem_manual: boolean
          projeto_id: string
          responder_ate: string | null
          resposta_cliente: string | null
          resposta_cliente_comentario: string | null
          resposta_cliente_em: string | null
          resposta_cliente_id: string | null
          resposta_cliente_ip: unknown
          resposta_cliente_nome: string | null
          resposta_cliente_user_agent: string | null
          status: string | null
          tipo: string
          updated_at: string | null
          updated_by: string | null
          valor_aditivo: number | null
        }
        Insert: {
          adiado_ate?: string | null
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string | null
          created_by?: string | null
          custo_estimado?: number | null
          deleted_at?: string | null
          descricao: string
          descricao_cliente?: string | null
          empresa_id: string
          enviado_cliente_em?: string | null
          horas_estimadas?: number | null
          id?: string
          impacto_prazo_dias?: number | null
          justificativa?: string | null
          motivo_cliente?: string | null
          origem_manual?: boolean
          projeto_id: string
          responder_ate?: string | null
          resposta_cliente?: string | null
          resposta_cliente_comentario?: string | null
          resposta_cliente_em?: string | null
          resposta_cliente_id?: string | null
          resposta_cliente_ip?: unknown
          resposta_cliente_nome?: string | null
          resposta_cliente_user_agent?: string | null
          status?: string | null
          tipo: string
          updated_at?: string | null
          updated_by?: string | null
          valor_aditivo?: number | null
        }
        Update: {
          adiado_ate?: string | null
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string | null
          created_by?: string | null
          custo_estimado?: number | null
          deleted_at?: string | null
          descricao?: string
          descricao_cliente?: string | null
          empresa_id?: string
          enviado_cliente_em?: string | null
          horas_estimadas?: number | null
          id?: string
          impacto_prazo_dias?: number | null
          justificativa?: string | null
          motivo_cliente?: string | null
          origem_manual?: boolean
          projeto_id?: string
          responder_ate?: string | null
          resposta_cliente?: string | null
          resposta_cliente_comentario?: string | null
          resposta_cliente_em?: string | null
          resposta_cliente_id?: string | null
          resposta_cliente_ip?: unknown
          resposta_cliente_nome?: string | null
          resposta_cliente_user_agent?: string | null
          status?: string | null
          tipo?: string
          updated_at?: string | null
          updated_by?: string | null
          valor_aditivo?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "escopos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escopos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escopos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      estimativa_ajustes_empresa: {
        Row: {
          adicionais: Json
          empresa_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          adicionais?: Json
          empresa_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          adicionais?: Json
          empresa_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estimativa_ajustes_empresa_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      estimativa_obra_versoes: {
        Row: {
          created_at: string
          created_by: string
          empresa_id: string
          estimativa_id: string
          ficha: Json
          id: string
          nota: string | null
          parametros_validados: boolean
          premissas: Json
          resultado: Json
          versao: number
        }
        Insert: {
          created_at?: string
          created_by?: string
          empresa_id: string
          estimativa_id: string
          ficha: Json
          id?: string
          nota?: string | null
          parametros_validados?: boolean
          premissas: Json
          resultado: Json
          versao?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          empresa_id?: string
          estimativa_id?: string
          ficha?: Json
          id?: string
          nota?: string | null
          parametros_validados?: boolean
          premissas?: Json
          resultado?: Json
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "estimativa_obra_versoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimativa_obra_versoes_estimativa_id_fkey"
            columns: ["estimativa_id"]
            isOneToOne: false
            referencedRelation: "estimativas_obra"
            referencedColumns: ["id"]
          },
        ]
      }
      estimativa_parametros: {
        Row: {
          id: string
          parametros: Json
          updated_at: string
          updated_by: string | null
          validado_em: string | null
          validado_por: string | null
        }
        Insert: {
          id?: string
          parametros: Json
          updated_at?: string
          updated_by?: string | null
          validado_em?: string | null
          validado_por?: string | null
        }
        Update: {
          id?: string
          parametros?: Json
          updated_at?: string
          updated_by?: string | null
          validado_em?: string | null
          validado_por?: string | null
        }
        Relationships: []
      }
      estimativas_obra: {
        Row: {
          cliente_id: string | null
          cliente_nome: string | null
          created_at: string
          created_by: string
          empresa_id: string
          ficha: Json
          id: string
          lead_id: string | null
          nome: string
          obra_id: string | null
          premissas: Json
          proposta_id: string | null
          resultado: Json | null
          status: string
          updated_at: string
          versao_atual: number
        }
        Insert: {
          cliente_id?: string | null
          cliente_nome?: string | null
          created_at?: string
          created_by?: string
          empresa_id: string
          ficha: Json
          id?: string
          lead_id?: string | null
          nome: string
          obra_id?: string | null
          premissas?: Json
          proposta_id?: string | null
          resultado?: Json | null
          status?: string
          updated_at?: string
          versao_atual?: number
        }
        Update: {
          cliente_id?: string | null
          cliente_nome?: string | null
          created_at?: string
          created_by?: string
          empresa_id?: string
          ficha?: Json
          id?: string
          lead_id?: string | null
          nome?: string
          obra_id?: string | null
          premissas?: Json
          proposta_id?: string | null
          resultado?: Json | null
          status?: string
          updated_at?: string
          versao_atual?: number
        }
        Relationships: [
          {
            foreignKeyName: "estimativas_obra_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimativas_obra_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimativas_obra_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimativas_obra_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimativas_obra_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimativas_obra_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "propostas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimativas_obra_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "propostas_retorno"
            referencedColumns: ["proposta_id"]
          },
        ]
      }
      extrato_importacoes: {
        Row: {
          arquivo_hash: string
          arquivo_nome: string
          ate: string
          conta_id: string
          criado_em: string
          criado_por: string | null
          de: string
          empresa_id: string
          id: string
          novas: number
          repetidas: number
        }
        Insert: {
          arquivo_hash: string
          arquivo_nome: string
          ate: string
          conta_id: string
          criado_em?: string
          criado_por?: string | null
          de: string
          empresa_id: string
          id?: string
          novas?: number
          repetidas?: number
        }
        Update: {
          arquivo_hash?: string
          arquivo_nome?: string
          ate?: string
          conta_id?: string
          criado_em?: string
          criado_por?: string | null
          de?: string
          empresa_id?: string
          id?: string
          novas?: number
          repetidas?: number
        }
        Relationships: [
          {
            foreignKeyName: "extrato_importacoes_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_importacoes_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "view_financas_resumo"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "extrato_importacoes_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_importacoes_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "extrato_importacoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      extrato_movimento_alvos: {
        Row: {
          alvo_id: string
          empresa_id: string
          estado_anterior: Json
          movimento_id: string
          parcial: boolean
          tipo: string
        }
        Insert: {
          alvo_id: string
          empresa_id: string
          estado_anterior: Json
          movimento_id: string
          parcial?: boolean
          tipo: string
        }
        Update: {
          alvo_id?: string
          empresa_id?: string
          estado_anterior?: Json
          movimento_id?: string
          parcial?: boolean
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "extrato_movimento_alvos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_movimento_alvos_movimento_id_fkey"
            columns: ["movimento_id"]
            isOneToOne: false
            referencedRelation: "extrato_movimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      extrato_movimentos: {
        Row: {
          alvo_id: string | null
          alvo_tipo: string | null
          chave: string
          conta_id: string
          criou_alvo: boolean
          data: string
          decidido_em: string | null
          decidido_por: string | null
          descricao: string
          empresa_id: string
          estado_anterior: Json | null
          id: string
          importacao_id: string
          motivo: string | null
          situacao: string
          valor: number
        }
        Insert: {
          alvo_id?: string | null
          alvo_tipo?: string | null
          chave: string
          conta_id: string
          criou_alvo?: boolean
          data: string
          decidido_em?: string | null
          decidido_por?: string | null
          descricao: string
          empresa_id: string
          estado_anterior?: Json | null
          id?: string
          importacao_id: string
          motivo?: string | null
          situacao?: string
          valor: number
        }
        Update: {
          alvo_id?: string | null
          alvo_tipo?: string | null
          chave?: string
          conta_id?: string
          criou_alvo?: boolean
          data?: string
          decidido_em?: string | null
          decidido_por?: string | null
          descricao?: string
          empresa_id?: string
          estado_anterior?: Json | null
          id?: string
          importacao_id?: string
          motivo?: string | null
          situacao?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "extrato_movimentos_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_movimentos_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "view_financas_resumo"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "extrato_movimentos_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_movimentos_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "extrato_movimentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_movimentos_importacao_id_fkey"
            columns: ["importacao_id"]
            isOneToOne: false
            referencedRelation: "extrato_importacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      faturas: {
        Row: {
          ano_referencia: number
          cartao_id: string
          conta_pagamento_id: string | null
          created_at: string | null
          created_by: string | null
          data_fim: string
          data_inicio: string
          data_pagamento: string | null
          data_vencimento: string
          deleted_at: string | null
          empresa_id: string
          id: string
          idempotency_key: string | null
          mes_referencia: number
          status: string
          updated_at: string | null
          updated_by: string | null
          valor_pago: number
          valor_total: number
        }
        Insert: {
          ano_referencia: number
          cartao_id: string
          conta_pagamento_id?: string | null
          created_at?: string | null
          created_by?: string | null
          data_fim: string
          data_inicio: string
          data_pagamento?: string | null
          data_vencimento: string
          deleted_at?: string | null
          empresa_id: string
          id?: string
          idempotency_key?: string | null
          mes_referencia: number
          status?: string
          updated_at?: string | null
          updated_by?: string | null
          valor_pago?: number
          valor_total?: number
        }
        Update: {
          ano_referencia?: number
          cartao_id?: string
          conta_pagamento_id?: string | null
          created_at?: string | null
          created_by?: string | null
          data_fim?: string
          data_inicio?: string
          data_pagamento?: string | null
          data_vencimento?: string
          deleted_at?: string | null
          empresa_id?: string
          id?: string
          idempotency_key?: string | null
          mes_referencia?: number
          status?: string
          updated_at?: string | null
          updated_by?: string | null
          valor_pago?: number
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "faturas_cartao_id_fkey"
            columns: ["cartao_id"]
            isOneToOne: false
            referencedRelation: "cartoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_cartao_id_fkey"
            columns: ["cartao_id"]
            isOneToOne: false
            referencedRelation: "view_cartao_resumo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_conta_pagamento_id_fkey"
            columns: ["conta_pagamento_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_conta_pagamento_id_fkey"
            columns: ["conta_pagamento_id"]
            isOneToOne: false
            referencedRelation: "view_financas_resumo"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "faturas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_flags: {
        Row: {
          created_at: string
          description: string | null
          enabled_for_all: boolean
          enabled_for_empresas: string[]
          key: string
          percentage: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          enabled_for_all?: boolean
          enabled_for_empresas?: string[]
          key: string
          percentage?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled_for_all?: boolean
          enabled_for_empresas?: string[]
          key?: string
          percentage?: number
          updated_at?: string
        }
        Relationships: []
      }
      feature_suggestion_eventos: {
        Row: {
          autor_id: string | null
          chamado_id: string
          created_at: string
          de: string | null
          id: string
          para: string | null
          reabertura: boolean
          tipo: string
          tipo_autor: string
        }
        Insert: {
          autor_id?: string | null
          chamado_id: string
          created_at?: string
          de?: string | null
          id?: string
          para?: string | null
          reabertura?: boolean
          tipo: string
          tipo_autor: string
        }
        Update: {
          autor_id?: string | null
          chamado_id?: string
          created_at?: string
          de?: string | null
          id?: string
          para?: string | null
          reabertura?: boolean
          tipo?: string
          tipo_autor?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_suggestion_eventos_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "feature_suggestions"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_suggestion_mensagens: {
        Row: {
          anexos: Json
          autor_id: string | null
          chamado_id: string
          client_msg_id: string | null
          conteudo: string
          created_at: string
          id: string
          notificado_em: string | null
          tipo_autor: string
          visibilidade: string
        }
        Insert: {
          anexos?: Json
          autor_id?: string | null
          chamado_id: string
          client_msg_id?: string | null
          conteudo: string
          created_at?: string
          id?: string
          notificado_em?: string | null
          tipo_autor: string
          visibilidade?: string
        }
        Update: {
          anexos?: Json
          autor_id?: string | null
          chamado_id?: string
          client_msg_id?: string | null
          conteudo?: string
          created_at?: string
          id?: string
          notificado_em?: string | null
          tipo_autor?: string
          visibilidade?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_suggestion_mensagens_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "feature_suggestions"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_suggestions: {
        Row: {
          categoria: string
          contexto: Json | null
          created_at: string
          created_by: string
          descricao: string
          empresa_id: string | null
          id: string
          origem: string
          primeira_resposta_em: string | null
          print_path: string | null
          prioridade: string
          protocolo: string
          resolvido_em: string | null
          responsavel_id: string | null
          sentry_event_id: string | null
          status_atendimento: string
          status_interno: string
          tipo: string
          titulo: string | null
          ultima_interacao_em: string
        }
        Insert: {
          categoria?: string
          contexto?: Json | null
          created_at?: string
          created_by: string
          descricao: string
          empresa_id?: string | null
          id?: string
          origem?: string
          primeira_resposta_em?: string | null
          print_path?: string | null
          prioridade?: string
          protocolo?: string
          resolvido_em?: string | null
          responsavel_id?: string | null
          sentry_event_id?: string | null
          status_atendimento?: string
          status_interno?: string
          tipo?: string
          titulo?: string | null
          ultima_interacao_em?: string
        }
        Update: {
          categoria?: string
          contexto?: Json | null
          created_at?: string
          created_by?: string
          descricao?: string
          empresa_id?: string | null
          id?: string
          origem?: string
          primeira_resposta_em?: string | null
          print_path?: string | null
          prioridade?: string
          protocolo?: string
          resolvido_em?: string | null
          responsavel_id?: string | null
          sentry_event_id?: string | null
          status_atendimento?: string
          status_interno?: string
          tipo?: string
          titulo?: string | null
          ultima_interacao_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_suggestions_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feature_suggestions_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feature_suggestions_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      fechamentos: {
        Row: {
          comentario: string | null
          dados: Json
          empresa_id: string
          gerado_em: string
          gerado_por: string | null
          gerado_por_nome: string | null
          id: string
          mes: string
          versao: number
        }
        Insert: {
          comentario?: string | null
          dados: Json
          empresa_id: string
          gerado_em?: string
          gerado_por?: string | null
          gerado_por_nome?: string | null
          id?: string
          mes: string
          versao: number
        }
        Update: {
          comentario?: string | null
          dados?: Json
          empresa_id?: string
          gerado_em?: string
          gerado_por?: string | null
          gerado_por_nome?: string | null
          id?: string
          mes?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "fechamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fechamentos_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fechamentos_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      fluxos_disciplinas: {
        Row: {
          ativo: boolean | null
          created_at: string | null
          created_by: string | null
          deleted_at: string | null
          descricao: string | null
          empresa_id: string
          etapas: Json
          id: string
          nome: string
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          ativo?: boolean | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          empresa_id: string
          etapas?: Json
          id?: string
          nome: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          ativo?: boolean | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          empresa_id?: string
          etapas?: Json
          id?: string
          nome?: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fluxos_disciplinas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      fluxos_obra: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          descricao: string | null
          empresa_id: string
          estrutura: Json
          id: string
          nome: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          empresa_id: string
          estrutura?: Json
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          empresa_id?: string
          estrutura?: Json
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fluxos_obra_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      folha_pagamento: {
        Row: {
          adicionais_manuais: Json
          adicional_variavel: number | null
          ano: number
          created_at: string
          data_pagamento: string | null
          detalhe_projetos: Json
          empresa_id: string
          id: string
          mes: number
          percentual_producao: number | null
          pessoa_id: string | null
          salario_fixo: number | null
          status: string | null
          total_area_projetada: number | null
          total_receber: number | null
          total_valor_base: number | null
          updated_at: string
          valor_m2: number | null
        }
        Insert: {
          adicionais_manuais?: Json
          adicional_variavel?: number | null
          ano: number
          created_at?: string
          data_pagamento?: string | null
          detalhe_projetos?: Json
          empresa_id: string
          id?: string
          mes: number
          percentual_producao?: number | null
          pessoa_id?: string | null
          salario_fixo?: number | null
          status?: string | null
          total_area_projetada?: number | null
          total_receber?: number | null
          total_valor_base?: number | null
          updated_at?: string
          valor_m2?: number | null
        }
        Update: {
          adicionais_manuais?: Json
          adicional_variavel?: number | null
          ano?: number
          created_at?: string
          data_pagamento?: string | null
          detalhe_projetos?: Json
          empresa_id?: string
          id?: string
          mes?: number
          percentual_producao?: number | null
          pessoa_id?: string | null
          salario_fixo?: number | null
          status?: string | null
          total_area_projetada?: number | null
          total_receber?: number | null
          total_valor_base?: number | null
          updated_at?: string
          valor_m2?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "folha_pagamento_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "folha_pagamento_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "folha_pagamento_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
        ]
      }
      fornecedor_avaliacao: {
        Row: {
          avaliado_em: string
          avaliado_por: string
          comentario: string | null
          cotacao_id: string
          empresa_id: string
          fornecedor_id: string
          id: string
          nota_demora: number | null
          nota_geral: number | null
          nota_prazo: number | null
          nota_preco: number | null
          nota_qualidade: number | null
          proposta_id: string
          updated_at: string
        }
        Insert: {
          avaliado_em?: string
          avaliado_por?: string
          comentario?: string | null
          cotacao_id: string
          empresa_id: string
          fornecedor_id: string
          id?: string
          nota_demora?: number | null
          nota_geral?: number | null
          nota_prazo?: number | null
          nota_preco?: number | null
          nota_qualidade?: number | null
          proposta_id: string
          updated_at?: string
        }
        Update: {
          avaliado_em?: string
          avaliado_por?: string
          comentario?: string | null
          cotacao_id?: string
          empresa_id?: string
          fornecedor_id?: string
          id?: string
          nota_demora?: number | null
          nota_geral?: number | null
          nota_prazo?: number | null
          nota_preco?: number | null
          nota_qualidade?: number | null
          proposta_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fornecedor_avaliacao_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "obra_cotacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fornecedor_avaliacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fornecedor_avaliacao_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fornecedor_avaliacao_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: true
            referencedRelation: "obra_cotacao_proposta"
            referencedColumns: ["id"]
          },
        ]
      }
      fornecedor_categorias: {
        Row: {
          chave: string
          empresa_id: string
          nome: string
        }
        Insert: {
          chave: string
          empresa_id: string
          nome: string
        }
        Update: {
          chave?: string
          empresa_id?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "fornecedor_categorias_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      fornecedores: {
        Row: {
          categorias: string[]
          cnpj: string | null
          contato: string | null
          created_at: string | null
          deleted_at: string | null
          email: string | null
          empresa_id: string
          id: string
          nome: string
          telefone: string | null
          updated_at: string | null
        }
        Insert: {
          categorias?: string[]
          cnpj?: string | null
          contato?: string | null
          created_at?: string | null
          deleted_at?: string | null
          email?: string | null
          empresa_id: string
          id?: string
          nome: string
          telefone?: string | null
          updated_at?: string | null
        }
        Update: {
          categorias?: string[]
          cnpj?: string | null
          contato?: string | null
          created_at?: string | null
          deleted_at?: string | null
          email?: string | null
          empresa_id?: string
          id?: string
          nome?: string
          telefone?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fornecedores_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      google_agenda_calendarios: {
        Row: {
          atualizado_em: string
          calendario_id: string
          cor: string | null
          empresa_id: string
          id: string
          nome: string
          pode_editar: boolean
          principal: boolean
          usuario_id: string
          visivel: boolean
        }
        Insert: {
          atualizado_em?: string
          calendario_id: string
          cor?: string | null
          empresa_id: string
          id?: string
          nome: string
          pode_editar?: boolean
          principal?: boolean
          usuario_id: string
          visivel?: boolean
        }
        Update: {
          atualizado_em?: string
          calendario_id?: string
          cor?: string | null
          empresa_id?: string
          id?: string
          nome?: string
          pode_editar?: boolean
          principal?: boolean
          usuario_id?: string
          visivel?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "google_agenda_calendarios_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      google_agenda_conexoes: {
        Row: {
          compartilhamento: string
          created_at: string
          empresa_id: string
          erro: string | null
          google_email: string
          lembrete_minutos: number | null
          refresh_token_cifrado: string
          sincronizado_em: string | null
          updated_at: string
          usuario_id: string
        }
        Insert: {
          compartilhamento?: string
          created_at?: string
          empresa_id: string
          erro?: string | null
          google_email: string
          lembrete_minutos?: number | null
          refresh_token_cifrado: string
          sincronizado_em?: string | null
          updated_at?: string
          usuario_id: string
        }
        Update: {
          compartilhamento?: string
          created_at?: string
          empresa_id?: string
          erro?: string | null
          google_email?: string
          lembrete_minutos?: number | null
          refresh_token_cifrado?: string
          sincronizado_em?: string | null
          updated_at?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_agenda_conexoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      google_drive_conexoes: {
        Row: {
          conectado_por: string | null
          created_at: string
          empresa_id: string
          google_email: string
          pasta_raiz_id: string
          refresh_token_cifrado: string
          updated_at: string
        }
        Insert: {
          conectado_por?: string | null
          created_at?: string
          empresa_id: string
          google_email: string
          pasta_raiz_id: string
          refresh_token_cifrado: string
          updated_at?: string
        }
        Update: {
          conectado_por?: string | null
          created_at?: string
          empresa_id?: string
          google_email?: string
          pasta_raiz_id?: string
          refresh_token_cifrado?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_drive_conexoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      google_drive_oauth_estados: {
        Row: {
          created_at: string
          empresa_id: string
          estado_hash: string
          expira_em: string
          retorno: string
          servico: string
          usuario_id: string
        }
        Insert: {
          created_at?: string
          empresa_id: string
          estado_hash: string
          expira_em: string
          retorno?: string
          servico?: string
          usuario_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          estado_hash?: string
          expira_em?: string
          retorno?: string
          servico?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_drive_oauth_estados_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      grupos_parcela: {
        Row: {
          categoria_id: string | null
          centro_custo_id: string | null
          contraparte_id: string | null
          contraparte_tipo: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          descricao: string | null
          dia_vencimento: number | null
          empresa_id: string
          id: string
          num_parcelas: number | null
          observacao: string | null
          periodicidade: string | null
          projeto_id: string | null
          renegociado_de: string | null
          status_agregado: string
          tipo_grupo: string
          tipo_lancamento: string
          total_original: number | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          categoria_id?: string | null
          centro_custo_id?: string | null
          contraparte_id?: string | null
          contraparte_tipo?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          dia_vencimento?: number | null
          empresa_id: string
          id?: string
          num_parcelas?: number | null
          observacao?: string | null
          periodicidade?: string | null
          projeto_id?: string | null
          renegociado_de?: string | null
          status_agregado?: string
          tipo_grupo?: string
          tipo_lancamento: string
          total_original?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          categoria_id?: string | null
          centro_custo_id?: string | null
          contraparte_id?: string | null
          contraparte_tipo?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          dia_vencimento?: number | null
          empresa_id?: string
          id?: string
          num_parcelas?: number | null
          observacao?: string | null
          periodicidade?: string | null
          projeto_id?: string | null
          renegociado_de?: string | null
          status_agregado?: string
          tipo_grupo?: string
          tipo_lancamento?: string
          total_original?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "grupos_parcela_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_parcela_centro_custo_id_fkey"
            columns: ["centro_custo_id"]
            isOneToOne: false
            referencedRelation: "centros_custo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_parcela_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_parcela_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_parcela_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_parcela_renegociado_de_fkey"
            columns: ["renegociado_de"]
            isOneToOne: false
            referencedRelation: "grupos_parcela"
            referencedColumns: ["id"]
          },
        ]
      }
      impersonation_sessions: {
        Row: {
          admin_id: string
          admin_role: string
          ended_at: string | null
          expires_at: string
          id: string
          ip_address: string | null
          started_at: string
          target_role: string
          user_agent: string | null
        }
        Insert: {
          admin_id: string
          admin_role: string
          ended_at?: string | null
          expires_at?: string
          id?: string
          ip_address?: string | null
          started_at?: string
          target_role: string
          user_agent?: string | null
        }
        Update: {
          admin_id?: string
          admin_role?: string
          ended_at?: string | null
          expires_at?: string
          id?: string
          ip_address?: string | null
          started_at?: string
          target_role?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      jobs: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          created_by: string | null
          empresa_id: string
          error: string | null
          id: string
          input: Json
          max_attempts: number
          progress: number
          result: Json | null
          stage: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["job_status"]
          tipo: string
          updated_at: string
        }
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id: string
          error?: string | null
          id?: string
          input?: Json
          max_attempts?: number
          progress?: number
          result?: Json | null
          stage?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          tipo: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          error?: string | null
          id?: string
          input?: Json
          max_attempts?: number
          progress?: number
          result?: Json | null
          stage?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_posicoes: {
        Row: {
          coluna: string
          empresa_id: string
          item_id: string
          posicao: number
          quadro: string
        }
        Insert: {
          coluna: string
          empresa_id?: string
          item_id: string
          posicao: number
          quadro: string
        }
        Update: {
          coluna?: string
          empresa_id?: string
          item_id?: string
          posicao?: number
          quadro?: string
        }
        Relationships: [
          {
            foreignKeyName: "kanban_posicoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      lancamento_anexos: {
        Row: {
          caminho: string
          created_at: string
          criado_por: string | null
          empresa_id: string
          grupo_parcela: string | null
          id: string
          lancamento_id: string
          mime: string
          nome: string
          tamanho_bytes: number
          tipo: string
          tipo_lancamento: string
        }
        Insert: {
          caminho: string
          created_at?: string
          criado_por?: string | null
          empresa_id?: string
          grupo_parcela?: string | null
          id?: string
          lancamento_id: string
          mime: string
          nome: string
          tamanho_bytes: number
          tipo?: string
          tipo_lancamento: string
        }
        Update: {
          caminho?: string
          created_at?: string
          criado_por?: string | null
          empresa_id?: string
          grupo_parcela?: string | null
          id?: string
          lancamento_id?: string
          mime?: string
          nome?: string
          tamanho_bytes?: number
          tipo?: string
          tipo_lancamento?: string
        }
        Relationships: [
          {
            foreignKeyName: "lancamento_anexos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamento_anexos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "lancamento_anexos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamento_anexos_grupo_parcela_fkey"
            columns: ["grupo_parcela"]
            isOneToOne: false
            referencedRelation: "grupos_parcela"
            referencedColumns: ["id"]
          },
        ]
      }
      lancamento_rateios: {
        Row: {
          centro_custo_id: string
          created_at: string
          created_by: string | null
          empresa_id: string
          id: string
          lancamento_id: string
          observacao: string | null
          percentual: number
          tipo_lancamento: string
          updated_at: string
          valor: number | null
        }
        Insert: {
          centro_custo_id: string
          created_at?: string
          created_by?: string | null
          empresa_id: string
          id?: string
          lancamento_id: string
          observacao?: string | null
          percentual: number
          tipo_lancamento: string
          updated_at?: string
          valor?: number | null
        }
        Update: {
          centro_custo_id?: string
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          id?: string
          lancamento_id?: string
          observacao?: string | null
          percentual?: number
          tipo_lancamento?: string
          updated_at?: string
          valor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lancamento_rateios_centro_custo_id_fkey"
            columns: ["centro_custo_id"]
            isOneToOne: false
            referencedRelation: "centros_custo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamento_rateios_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_atividades: {
        Row: {
          autor_id: string
          autor_nome: string
          created_at: string
          empresa_id: string
          id: string
          lead_id: string
          mencionados: string[]
          ocorrido_em: string
          texto: string
        }
        Insert: {
          autor_id?: string
          autor_nome?: string
          created_at?: string
          empresa_id: string
          id?: string
          lead_id: string
          mencionados?: string[]
          ocorrido_em?: string
          texto: string
        }
        Update: {
          autor_id?: string
          autor_nome?: string
          created_at?: string
          empresa_id?: string
          id?: string
          lead_id?: string
          mencionados?: string[]
          ocorrido_em?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_atividades_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_atividades_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "lead_atividades_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_atividades_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_atividades_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_etapas: {
        Row: {
          bucket: string
          cor: string | null
          created_at: string
          empresa_id: string
          id: string
          nome: string
          ordem: number
        }
        Insert: {
          bucket?: string
          cor?: string | null
          created_at?: string
          empresa_id: string
          id?: string
          nome: string
          ordem?: number
        }
        Update: {
          bucket?: string
          cor?: string | null
          created_at?: string
          empresa_id?: string
          id?: string
          nome?: string
          ordem?: number
        }
        Relationships: [
          {
            foreignKeyName: "lead_etapas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          cliente_id: string | null
          cnpj: string | null
          contato: string | null
          convertido_em: string | null
          created_at: string | null
          created_by: string | null
          deleted_at: string | null
          email: string | null
          empresa_id: string
          empresa_lead: string | null
          etapa_id: string | null
          id: string
          motivo_perda: string | null
          nome: string
          notas: string | null
          origem: string | null
          previsao_fechamento: string | null
          proximo_passo: string | null
          proximo_passo_em: string | null
          responsavel_id: string | null
          sobrenome: string | null
          status: string | null
          sugestao_dispensada_em: string | null
          updated_at: string | null
          valor_estimado: number | null
        }
        Insert: {
          cliente_id?: string | null
          cnpj?: string | null
          contato?: string | null
          convertido_em?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          email?: string | null
          empresa_id: string
          empresa_lead?: string | null
          etapa_id?: string | null
          id?: string
          motivo_perda?: string | null
          nome: string
          notas?: string | null
          origem?: string | null
          previsao_fechamento?: string | null
          proximo_passo?: string | null
          proximo_passo_em?: string | null
          responsavel_id?: string | null
          sobrenome?: string | null
          status?: string | null
          sugestao_dispensada_em?: string | null
          updated_at?: string | null
          valor_estimado?: number | null
        }
        Update: {
          cliente_id?: string | null
          cnpj?: string | null
          contato?: string | null
          convertido_em?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          email?: string | null
          empresa_id?: string
          empresa_lead?: string | null
          etapa_id?: string | null
          id?: string
          motivo_perda?: string | null
          nome?: string
          notas?: string | null
          origem?: string | null
          previsao_fechamento?: string | null
          proximo_passo?: string | null
          proximo_passo_em?: string | null
          responsavel_id?: string | null
          sobrenome?: string | null
          status?: string | null
          sugestao_dispensada_em?: string | null
          updated_at?: string | null
          valor_estimado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "lead_etapas"
            referencedColumns: ["id"]
          },
        ]
      }
      maquininhas: {
        Row: {
          conta_id: string | null
          created_at: string
          deleted_at: string | null
          dias_credito: number
          dias_debito: number
          empresa_id: string
          id: string
          nome: string
          recebimento: string
          taxa_debito: number
          taxas_credito: Json
          updated_at: string
        }
        Insert: {
          conta_id?: string | null
          created_at?: string
          deleted_at?: string | null
          dias_credito?: number
          dias_debito?: number
          empresa_id: string
          id?: string
          nome: string
          recebimento?: string
          taxa_debito?: number
          taxas_credito?: Json
          updated_at?: string
        }
        Update: {
          conta_id?: string | null
          created_at?: string
          deleted_at?: string | null
          dias_credito?: number
          dias_debito?: number
          empresa_id?: string
          id?: string
          nome?: string
          recebimento?: string
          taxa_debito?: number
          taxas_credito?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maquininhas_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maquininhas_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "view_financas_resumo"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "maquininhas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      marcos_faturamento: {
        Row: {
          created_at: string | null
          created_by: string | null
          data_faturada: string | null
          data_prevista: string | null
          deleted_at: string | null
          disciplina: string | null
          empresa_id: string
          id: string
          nome: string
          percentual: number | null
          projeto_id: string | null
          receita_id: string | null
          status: string | null
          updated_at: string | null
          updated_by: string | null
          valor: number
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          data_faturada?: string | null
          data_prevista?: string | null
          deleted_at?: string | null
          disciplina?: string | null
          empresa_id: string
          id?: string
          nome: string
          percentual?: number | null
          projeto_id?: string | null
          receita_id?: string | null
          status?: string | null
          updated_at?: string | null
          updated_by?: string | null
          valor: number
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          data_faturada?: string | null
          data_prevista?: string | null
          deleted_at?: string | null
          disciplina?: string | null
          empresa_id?: string
          id?: string
          nome?: string
          percentual?: number | null
          projeto_id?: string | null
          receita_id?: string | null
          status?: string | null
          updated_at?: string | null
          updated_by?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "marcos_faturamento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marcos_faturamento_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marcos_faturamento_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marcos_faturamento_receita_id_fkey"
            columns: ["receita_id"]
            isOneToOne: false
            referencedRelation: "receitas"
            referencedColumns: ["id"]
          },
        ]
      }
      metas: {
        Row: {
          alvo: number
          atual: number
          auto_sync: boolean | null
          categoria: string | null
          created_at: string
          deleted_at: string | null
          descricao: string | null
          empresa_id: string | null
          id: string
          indicador: string | null
          nome: string
          periodo_inicio: string | null
          pessoa_id: string | null
          prazo: string | null
          projeto_id: string | null
          recorrencia: string
          sync_filtro: Json | null
          sync_fonte: string | null
          tipo: string
          unidade: string
          unidade_rotulo: string | null
        }
        Insert: {
          alvo: number
          atual?: number
          auto_sync?: boolean | null
          categoria?: string | null
          created_at?: string
          deleted_at?: string | null
          descricao?: string | null
          empresa_id?: string | null
          id?: string
          indicador?: string | null
          nome: string
          periodo_inicio?: string | null
          pessoa_id?: string | null
          prazo?: string | null
          projeto_id?: string | null
          recorrencia?: string
          sync_filtro?: Json | null
          sync_fonte?: string | null
          tipo?: string
          unidade?: string
          unidade_rotulo?: string | null
        }
        Update: {
          alvo?: number
          atual?: number
          auto_sync?: boolean | null
          categoria?: string | null
          created_at?: string
          deleted_at?: string | null
          descricao?: string | null
          empresa_id?: string | null
          id?: string
          indicador?: string | null
          nome?: string
          periodo_inicio?: string | null
          pessoa_id?: string | null
          prazo?: string | null
          projeto_id?: string | null
          recorrencia?: string
          sync_filtro?: Json | null
          sync_fonte?: string | null
          tipo?: string
          unidade?: string
          unidade_rotulo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "metas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metas_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metas_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metas_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "metas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_backup_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      notificacao_preferencias: {
        Row: {
          categoria: string
          created_at: string
          email: boolean | null
          empresa_id: string
          id: string
          in_app: boolean
          push: boolean | null
          updated_at: string
          user_id: string
        }
        Insert: {
          categoria: string
          created_at?: string
          email?: boolean | null
          empresa_id: string
          id?: string
          in_app?: boolean
          push?: boolean | null
          updated_at?: string
          user_id: string
        }
        Update: {
          categoria?: string
          created_at?: string
          email?: boolean | null
          empresa_id?: string
          id?: string
          in_app?: boolean
          push?: boolean | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacao_preferencias_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacao_preferencias_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacao_preferencias_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      notificacoes: {
        Row: {
          arquivada_em: string | null
          categoria: string
          created_at: string
          destinatario_id: string
          email_enviado_em: string | null
          empresa_id: string
          expires_at: string | null
          id: string
          lido_em: string | null
          link: string | null
          mensagem: string | null
          referencia_id: string | null
          referencia_tipo: string | null
          severidade: string
          tipo: string
          titulo: string
        }
        Insert: {
          arquivada_em?: string | null
          categoria: string
          created_at?: string
          destinatario_id: string
          email_enviado_em?: string | null
          empresa_id: string
          expires_at?: string | null
          id?: string
          lido_em?: string | null
          link?: string | null
          mensagem?: string | null
          referencia_id?: string | null
          referencia_tipo?: string | null
          severidade?: string
          tipo: string
          titulo: string
        }
        Update: {
          arquivada_em?: string | null
          categoria?: string
          created_at?: string
          destinatario_id?: string
          email_enviado_em?: string | null
          empresa_id?: string
          expires_at?: string | null
          id?: string
          lido_em?: string | null
          link?: string | null
          mensagem?: string | null
          referencia_id?: string | null
          referencia_tipo?: string | null
          severidade?: string
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacoes_destinatario_id_fkey"
            columns: ["destinatario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_destinatario_id_fkey"
            columns: ["destinatario_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "notificacoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_ambiente_etapa: {
        Row: {
          ambiente_id: string
          atualizado_por: string | null
          created_at: string
          empresa_id: string
          etapa: string
          id: string
          situacao: string
          updated_at: string
        }
        Insert: {
          ambiente_id: string
          atualizado_por?: string | null
          created_at?: string
          empresa_id?: string
          etapa: string
          id?: string
          situacao: string
          updated_at?: string
        }
        Update: {
          ambiente_id?: string
          atualizado_por?: string | null
          created_at?: string
          empresa_id?: string
          etapa?: string
          id?: string
          situacao?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_ambiente_etapa_ambiente_id_fkey"
            columns: ["ambiente_id"]
            isOneToOne: false
            referencedRelation: "obra_planta_ambiente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_ambiente_etapa_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_ambiente_etapa_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "obra_ambiente_etapa_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_antes_fechar: {
        Row: {
          criado_em: string
          criado_por: string | null
          empresa_id: string
          fecha_em: string | null
          fechado_em: string | null
          fotos_minimas: number
          id: string
          mostrar: string | null
          o_que: string
          obra_id: string
          onde: string | null
        }
        Insert: {
          criado_em?: string
          criado_por?: string | null
          empresa_id: string
          fecha_em?: string | null
          fechado_em?: string | null
          fotos_minimas?: number
          id?: string
          mostrar?: string | null
          o_que: string
          obra_id: string
          onde?: string | null
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          empresa_id?: string
          fecha_em?: string | null
          fechado_em?: string | null
          fotos_minimas?: number
          id?: string
          mostrar?: string | null
          o_que?: string
          obra_id?: string
          onde?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "obra_antes_fechar_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_antes_fechar_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "obra_antes_fechar_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_antes_fechar_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_conta_lancamento: {
        Row: {
          comprovante_url: string | null
          confirmada_portal: boolean
          created_at: string
          created_by: string
          data: string
          deleted_at: string | null
          descricao: string
          empresa_id: string
          fornecedor_id: string | null
          id: string
          obra_frente_id: string | null
          obra_id: string
          pago_por: string | null
          quantidade: number | null
          tipo: string
          unidade: string | null
          updated_at: string
          updated_by: string | null
          valor: number
        }
        Insert: {
          comprovante_url?: string | null
          confirmada_portal?: boolean
          created_at?: string
          created_by?: string
          data: string
          deleted_at?: string | null
          descricao: string
          empresa_id: string
          fornecedor_id?: string | null
          id?: string
          obra_frente_id?: string | null
          obra_id: string
          pago_por?: string | null
          quantidade?: number | null
          tipo: string
          unidade?: string | null
          updated_at?: string
          updated_by?: string | null
          valor: number
        }
        Update: {
          comprovante_url?: string | null
          confirmada_portal?: boolean
          created_at?: string
          created_by?: string
          data?: string
          deleted_at?: string | null
          descricao?: string
          empresa_id?: string
          fornecedor_id?: string | null
          id?: string
          obra_frente_id?: string | null
          obra_id?: string
          pago_por?: string | null
          quantidade?: number | null
          tipo?: string
          unidade?: string | null
          updated_at?: string
          updated_by?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "obra_conta_lancamento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_conta_lancamento_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_conta_lancamento_obra_frente_id_fkey"
            columns: ["obra_frente_id"]
            isOneToOne: false
            referencedRelation: "obra_frente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_conta_lancamento_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_cotacao: {
        Row: {
          created_at: string
          created_by: string
          deleted_at: string | null
          descricao: string
          empresa_id: string
          id: string
          obra_frente_id: string | null
          obra_id: string
          observacoes: string | null
          prazo_necessidade: string | null
          proposta_vencedora_id: string | null
          quantidade: number | null
          status: string
          tipo: string
          unidade: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          descricao: string
          empresa_id: string
          id?: string
          obra_frente_id?: string | null
          obra_id: string
          observacoes?: string | null
          prazo_necessidade?: string | null
          proposta_vencedora_id?: string | null
          quantidade?: number | null
          status?: string
          tipo?: string
          unidade?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          descricao?: string
          empresa_id?: string
          id?: string
          obra_frente_id?: string | null
          obra_id?: string
          observacoes?: string | null
          prazo_necessidade?: string | null
          proposta_vencedora_id?: string | null
          quantidade?: number | null
          status?: string
          tipo?: string
          unidade?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "obra_cotacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_cotacao_obra_frente_id_fkey"
            columns: ["obra_frente_id"]
            isOneToOne: false
            referencedRelation: "obra_frente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_cotacao_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_cotacao_vencedora_fk"
            columns: ["proposta_vencedora_id"]
            isOneToOne: false
            referencedRelation: "obra_cotacao_proposta"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_cotacao_convite: {
        Row: {
          aberto_em: string | null
          cotacao_id: string
          created_at: string
          created_by: string
          empresa_id: string
          expira_em: string
          fornecedor_id: string
          fornecedor_nome: string
          id: string
          proposta_id: string | null
          respondido_em: string | null
          revogado_em: string | null
          token_hash: string
        }
        Insert: {
          aberto_em?: string | null
          cotacao_id: string
          created_at?: string
          created_by?: string
          empresa_id: string
          expira_em: string
          fornecedor_id: string
          fornecedor_nome: string
          id?: string
          proposta_id?: string | null
          respondido_em?: string | null
          revogado_em?: string | null
          token_hash: string
        }
        Update: {
          aberto_em?: string | null
          cotacao_id?: string
          created_at?: string
          created_by?: string
          empresa_id?: string
          expira_em?: string
          fornecedor_id?: string
          fornecedor_nome?: string
          id?: string
          proposta_id?: string | null
          respondido_em?: string | null
          revogado_em?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_cotacao_convite_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "obra_cotacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_cotacao_convite_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_cotacao_convite_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_cotacao_convite_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "obra_cotacao_proposta"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_cotacao_proposta: {
        Row: {
          condicao_pagamento: string | null
          cotacao_id: string
          created_at: string
          created_by: string
          deleted_at: string | null
          desconto_pct: number | null
          empresa_id: string
          fornecedor_id: string | null
          fornecedor_nome: string | null
          id: string
          link_orcamento: string | null
          observacoes: string | null
          origem: string
          prazo_entrega_dias: number | null
          quantidade: number | null
          unidade: string | null
          updated_at: string
          updated_by: string | null
          valor: number
          valor_parcelado: number | null
        }
        Insert: {
          condicao_pagamento?: string | null
          cotacao_id: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          desconto_pct?: number | null
          empresa_id: string
          fornecedor_id?: string | null
          fornecedor_nome?: string | null
          id?: string
          link_orcamento?: string | null
          observacoes?: string | null
          origem?: string
          prazo_entrega_dias?: number | null
          quantidade?: number | null
          unidade?: string | null
          updated_at?: string
          updated_by?: string | null
          valor: number
          valor_parcelado?: number | null
        }
        Update: {
          condicao_pagamento?: string | null
          cotacao_id?: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          desconto_pct?: number | null
          empresa_id?: string
          fornecedor_id?: string | null
          fornecedor_nome?: string | null
          id?: string
          link_orcamento?: string | null
          observacoes?: string | null
          origem?: string
          prazo_entrega_dias?: number | null
          quantidade?: number | null
          unidade?: string | null
          updated_at?: string
          updated_by?: string | null
          valor?: number
          valor_parcelado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "obra_cotacao_proposta_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "obra_cotacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_cotacao_proposta_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_cotacao_proposta_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_cotacao_proposta_item: {
        Row: {
          created_at: string
          descricao: string
          empresa_id: string
          id: string
          ordem: number
          preco_unitario: number | null
          proposta_id: string
          quantidade: number | null
          unidade: string | null
          updated_at: string
          valor_total: number
        }
        Insert: {
          created_at?: string
          descricao: string
          empresa_id: string
          id?: string
          ordem?: number
          preco_unitario?: number | null
          proposta_id: string
          quantidade?: number | null
          unidade?: string | null
          updated_at?: string
          valor_total?: number
        }
        Update: {
          created_at?: string
          descricao?: string
          empresa_id?: string
          id?: string
          ordem?: number
          preco_unitario?: number | null
          proposta_id?: string
          quantidade?: number | null
          unidade?: string | null
          updated_at?: string
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "obra_cotacao_proposta_item_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_cotacao_proposta_item_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "obra_cotacao_proposta"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_frente: {
        Row: {
          created_at: string
          data_fim: string | null
          data_inicio: string | null
          empresa_id: string
          fornecedor_id: string | null
          id: string
          nivel: string
          nome: string
          obra_id: string
          ordem: number
          parent_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          empresa_id: string
          fornecedor_id?: string | null
          id?: string
          nivel?: string
          nome: string
          obra_id: string
          ordem?: number
          parent_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          empresa_id?: string
          fornecedor_id?: string | null
          id?: string
          nivel?: string
          nome?: string
          obra_id?: string
          ordem?: number
          parent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_frente_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_frente_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_frente_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_frente_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "obra_frente"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_material: {
        Row: {
          categoria: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          empresa_id: string
          id: string
          nome: string
          obra_id: string
          unidade: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          categoria?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          empresa_id: string
          id?: string
          nome: string
          obra_id: string
          unidade: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          categoria?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          empresa_id?: string
          id?: string
          nome?: string
          obra_id?: string
          unidade?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "obra_material_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_material_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_material_mov: {
        Row: {
          created_at: string
          created_by: string
          data: string
          deleted_at: string | null
          empresa_id: string
          id: string
          obra_conta_lancamento_id: string | null
          obra_frente_id: string | null
          obra_id: string
          obra_material_id: string
          obra_rdo_id: string | null
          observacoes: string | null
          quantidade: number
          tipo: string
          updated_at: string
          updated_by: string | null
          valor_unitario: number | null
        }
        Insert: {
          created_at?: string
          created_by?: string
          data: string
          deleted_at?: string | null
          empresa_id: string
          id?: string
          obra_conta_lancamento_id?: string | null
          obra_frente_id?: string | null
          obra_id: string
          obra_material_id: string
          obra_rdo_id?: string | null
          observacoes?: string | null
          quantidade: number
          tipo: string
          updated_at?: string
          updated_by?: string | null
          valor_unitario?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string
          data?: string
          deleted_at?: string | null
          empresa_id?: string
          id?: string
          obra_conta_lancamento_id?: string | null
          obra_frente_id?: string | null
          obra_id?: string
          obra_material_id?: string
          obra_rdo_id?: string | null
          observacoes?: string | null
          quantidade?: number
          tipo?: string
          updated_at?: string
          updated_by?: string | null
          valor_unitario?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "obra_material_mov_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_material_mov_obra_conta_lancamento_id_fkey"
            columns: ["obra_conta_lancamento_id"]
            isOneToOne: false
            referencedRelation: "obra_conta_lancamento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_material_mov_obra_frente_id_fkey"
            columns: ["obra_frente_id"]
            isOneToOne: false
            referencedRelation: "obra_frente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_material_mov_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_material_mov_obra_material_id_fkey"
            columns: ["obra_material_id"]
            isOneToOne: false
            referencedRelation: "obra_material"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_material_mov_obra_rdo_id_fkey"
            columns: ["obra_rdo_id"]
            isOneToOne: false
            referencedRelation: "obra_rdo"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_medicao_empreiteiro: {
        Row: {
          aprovado_em: string | null
          aprovado_por: string | null
          created_at: string
          created_by: string | null
          empresa_id: string
          fornecedor_id: string
          id: string
          lancamento_id: string | null
          medido_ate: string
          obra_frente_id: string | null
          obra_id: string
          quantidade_aprovada: number | null
          quantidade_cobrada: number
          quantidade_diario: number | null
          servico: string
          unidade: string
          updated_at: string
          valor_unitario: number
        }
        Insert: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          fornecedor_id: string
          id?: string
          lancamento_id?: string | null
          medido_ate: string
          obra_frente_id?: string | null
          obra_id: string
          quantidade_aprovada?: number | null
          quantidade_cobrada: number
          quantidade_diario?: number | null
          servico: string
          unidade: string
          updated_at?: string
          valor_unitario: number
        }
        Update: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          fornecedor_id?: string
          id?: string
          lancamento_id?: string | null
          medido_ate?: string
          obra_frente_id?: string | null
          obra_id?: string
          quantidade_aprovada?: number | null
          quantidade_cobrada?: number
          quantidade_diario?: number | null
          servico?: string
          unidade?: string
          updated_at?: string
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "obra_medicao_empreiteiro_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_medicao_empreiteiro_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_medicao_empreiteiro_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: true
            referencedRelation: "obra_conta_lancamento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_medicao_empreiteiro_obra_frente_id_fkey"
            columns: ["obra_frente_id"]
            isOneToOne: false
            referencedRelation: "obra_frente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_medicao_empreiteiro_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_orcamento_etapa: {
        Row: {
          created_at: string
          empresa_id: string
          id: string
          obra_frente_id: string
          obra_id: string
          updated_at: string
          valor_previsto: number
        }
        Insert: {
          created_at?: string
          empresa_id: string
          id?: string
          obra_frente_id: string
          obra_id: string
          updated_at?: string
          valor_previsto?: number
        }
        Update: {
          created_at?: string
          empresa_id?: string
          id?: string
          obra_frente_id?: string
          obra_id?: string
          updated_at?: string
          valor_previsto?: number
        }
        Relationships: [
          {
            foreignKeyName: "obra_orcamento_etapa_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_orcamento_etapa_obra_frente_id_fkey"
            columns: ["obra_frente_id"]
            isOneToOne: false
            referencedRelation: "obra_frente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_orcamento_etapa_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_passaporte_ambiente: {
        Row: {
          area_m2: number | null
          created_at: string
          empresa_id: string
          id: string
          nome: string
          obra_id: string
          observacoes: string | null
          ordem: number
          pavimento: string | null
          updated_at: string
        }
        Insert: {
          area_m2?: number | null
          created_at?: string
          empresa_id?: string
          id?: string
          nome: string
          obra_id: string
          observacoes?: string | null
          ordem?: number
          pavimento?: string | null
          updated_at?: string
        }
        Update: {
          area_m2?: number | null
          created_at?: string
          empresa_id?: string
          id?: string
          nome?: string
          obra_id?: string
          observacoes?: string | null
          ordem?: number
          pavimento?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_passaporte_ambiente_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_passaporte_ambiente_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_passaporte_envio: {
        Row: {
          conteudo: Json
          empresa_id: string
          enviado_em: string
          enviado_por: string | null
          obra_id: string
          planta: Json | null
          planta_lida_em: string | null
          vista_em: string | null
          vista_por_nome: string | null
        }
        Insert: {
          conteudo: Json
          empresa_id: string
          enviado_em?: string
          enviado_por?: string | null
          obra_id: string
          planta?: Json | null
          planta_lida_em?: string | null
          vista_em?: string | null
          vista_por_nome?: string | null
        }
        Update: {
          conteudo?: Json
          empresa_id?: string
          enviado_em?: string
          enviado_por?: string | null
          obra_id?: string
          planta?: Json | null
          planta_lida_em?: string | null
          vista_em?: string | null
          vista_por_nome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "obra_passaporte_envio_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_passaporte_envio_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_passaporte_envio_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "obra_passaporte_envio_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: true
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_passaporte_foto: {
        Row: {
          ambiente_id: string | null
          created_at: string
          empresa_id: string
          id: string
          legenda: string | null
          obra_id: string
          ordem: number
          path: string
          registro_id: string
        }
        Insert: {
          ambiente_id?: string | null
          created_at?: string
          empresa_id?: string
          id?: string
          legenda?: string | null
          obra_id: string
          ordem?: number
          path: string
          registro_id: string
        }
        Update: {
          ambiente_id?: string | null
          created_at?: string
          empresa_id?: string
          id?: string
          legenda?: string | null
          obra_id?: string
          ordem?: number
          path?: string
          registro_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_passaporte_foto_ambiente_id_obra_id_fkey"
            columns: ["ambiente_id", "obra_id"]
            isOneToOne: false
            referencedRelation: "obra_passaporte_ambiente"
            referencedColumns: ["id", "obra_id"]
          },
          {
            foreignKeyName: "obra_passaporte_foto_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_passaporte_foto_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_passaporte_foto_registro_id_fkey"
            columns: ["registro_id"]
            isOneToOne: false
            referencedRelation: "obra_registro"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_passaporte_item: {
        Row: {
          ambiente_id: string | null
          contato: string | null
          created_at: string
          empresa_id: string
          frequencia: string | null
          id: string
          obra_id: string
          onde: string | null
          ordem: number
          referencia: string | null
          responsavel: string | null
          tipo: string
          titulo: string
          updated_at: string
          vale_ate: string | null
        }
        Insert: {
          ambiente_id?: string | null
          contato?: string | null
          created_at?: string
          empresa_id?: string
          frequencia?: string | null
          id?: string
          obra_id: string
          onde?: string | null
          ordem?: number
          referencia?: string | null
          responsavel?: string | null
          tipo: string
          titulo: string
          updated_at?: string
          vale_ate?: string | null
        }
        Update: {
          ambiente_id?: string | null
          contato?: string | null
          created_at?: string
          empresa_id?: string
          frequencia?: string | null
          id?: string
          obra_id?: string
          onde?: string | null
          ordem?: number
          referencia?: string | null
          responsavel?: string | null
          tipo?: string
          titulo?: string
          updated_at?: string
          vale_ate?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "obra_passaporte_item_ambiente_id_obra_id_fkey"
            columns: ["ambiente_id", "obra_id"]
            isOneToOne: false
            referencedRelation: "obra_passaporte_ambiente"
            referencedColumns: ["id", "obra_id"]
          },
          {
            foreignKeyName: "obra_passaporte_item_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_passaporte_item_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_planejamento_mes: {
        Row: {
          created_at: string
          empresa_id: string
          id: string
          mes: string
          obra_frente_id: string
          obra_id: string
          percentual: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          empresa_id: string
          id?: string
          mes: string
          obra_frente_id: string
          obra_id: string
          percentual: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          id?: string
          mes?: string
          obra_frente_id?: string
          obra_id?: string
          percentual?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_planejamento_mes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_planejamento_mes_obra_frente_id_fkey"
            columns: ["obra_frente_id"]
            isOneToOne: false
            referencedRelation: "obra_frente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_planejamento_mes_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_planta_ambiente: {
        Row: {
          atualizado_por: string | null
          created_at: string
          empresa_id: string
          id: string
          nome: string
          nome_lido: string
          obra_id: string
          pavimento: string
          x: number
          y: number
        }
        Insert: {
          atualizado_por?: string | null
          created_at?: string
          empresa_id?: string
          id?: string
          nome: string
          nome_lido: string
          obra_id: string
          pavimento: string
          x: number
          y: number
        }
        Update: {
          atualizado_por?: string | null
          created_at?: string
          empresa_id?: string
          id?: string
          nome?: string
          nome_lido?: string
          obra_id?: string
          pavimento?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "obra_planta_ambiente_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_planta_ambiente_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "obra_planta_ambiente_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_planta_ambiente_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_previsao_dia: {
        Row: {
          chuva_mm: number
          data: string
          empresa_id: string
          latitude: number
          longitude: number
          modelos_chuva: number
          modelos_total: number
          obra_id: string
          previsto_em: string
        }
        Insert: {
          chuva_mm?: number
          data: string
          empresa_id: string
          latitude: number
          longitude: number
          modelos_chuva: number
          modelos_total: number
          obra_id: string
          previsto_em?: string
        }
        Update: {
          chuva_mm?: number
          data?: string
          empresa_id?: string
          latitude?: number
          longitude?: number
          modelos_chuva?: number
          modelos_total?: number
          obra_id?: string
          previsto_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_previsao_dia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_previsao_dia_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_projeto_arquivo: {
        Row: {
          caminho: string
          created_at: string
          criado_por: string | null
          detalhe: string | null
          disciplina: string | null
          empresa_id: string
          formato: string
          id: string
          nome: string
          obra_id: string
          status: string
          tamanho_bytes: number
        }
        Insert: {
          caminho: string
          created_at?: string
          criado_por?: string | null
          detalhe?: string | null
          disciplina?: string | null
          empresa_id?: string
          formato: string
          id?: string
          nome: string
          obra_id: string
          status?: string
          tamanho_bytes: number
        }
        Update: {
          caminho?: string
          created_at?: string
          criado_por?: string | null
          detalhe?: string | null
          disciplina?: string | null
          empresa_id?: string
          formato?: string
          id?: string
          nome?: string
          obra_id?: string
          status?: string
          tamanho_bytes?: number
        }
        Relationships: [
          {
            foreignKeyName: "obra_projeto_arquivo_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_projeto_arquivo_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "obra_projeto_arquivo_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_projeto_arquivo_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_projeto_etapa: {
        Row: {
          created_at: string
          detalhe: string | null
          empresa_id: string
          estado: string
          id: string
          obra_id: string
          texto: string
        }
        Insert: {
          created_at?: string
          detalhe?: string | null
          empresa_id: string
          estado?: string
          id?: string
          obra_id: string
          texto: string
        }
        Update: {
          created_at?: string
          detalhe?: string | null
          empresa_id?: string
          estado?: string
          id?: string
          obra_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_projeto_etapa_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_projeto_etapa_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_projeto_uso: {
        Row: {
          created_at: string
          empresa_id: string
          id: string
          obra_id: string | null
        }
        Insert: {
          created_at?: string
          empresa_id: string
          id?: string
          obra_id?: string | null
        }
        Update: {
          created_at?: string
          empresa_id?: string
          id?: string
          obra_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "obra_projeto_uso_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_projeto_uso_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_rdo: {
        Row: {
          atividades: string | null
          autor_id: string | null
          campo_account_id: string | null
          clima: string | null
          condicao_trabalho: string | null
          created_at: string
          created_by: string | null
          data: string
          efetivo: number | null
          empresa_id: string
          id: string
          obra_id: string
          ocorrencias: string | null
          pendencias: string | null
          updated_at: string
        }
        Insert: {
          atividades?: string | null
          autor_id?: string | null
          campo_account_id?: string | null
          clima?: string | null
          condicao_trabalho?: string | null
          created_at?: string
          created_by?: string | null
          data: string
          efetivo?: number | null
          empresa_id: string
          id?: string
          obra_id: string
          ocorrencias?: string | null
          pendencias?: string | null
          updated_at?: string
        }
        Update: {
          atividades?: string | null
          autor_id?: string | null
          campo_account_id?: string | null
          clima?: string | null
          condicao_trabalho?: string | null
          created_at?: string
          created_by?: string | null
          data?: string
          efetivo?: number | null
          empresa_id?: string
          id?: string
          obra_id?: string
          ocorrencias?: string | null
          pendencias?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_rdo_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "obra_rdo_campo_account_id_fkey"
            columns: ["campo_account_id"]
            isOneToOne: false
            referencedRelation: "campo_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_rdo_efetivo: {
        Row: {
          campo_account_id: string | null
          created_at: string
          created_by: string | null
          empresa_id: string
          fornecedor_id: string | null
          fornecedor_nome: string | null
          id: string
          quantidade: number
          rdo_id: string
        }
        Insert: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id: string
          fornecedor_id?: string | null
          fornecedor_nome?: string | null
          id?: string
          quantidade: number
          rdo_id: string
        }
        Update: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          fornecedor_id?: string | null
          fornecedor_nome?: string | null
          id?: string
          quantidade?: number
          rdo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_rdo_efetivo_campo_account_id_fkey"
            columns: ["campo_account_id"]
            isOneToOne: false
            referencedRelation: "campo_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_efetivo_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_efetivo_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_efetivo_rdo_id_fkey"
            columns: ["rdo_id"]
            isOneToOne: false
            referencedRelation: "obra_rdo"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_rdo_foto: {
        Row: {
          campo_account_id: string | null
          created_at: string
          created_by: string | null
          empresa_id: string
          id: string
          obra_id: string
          path: string
          rdo_id: string
        }
        Insert: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id: string
          id?: string
          obra_id: string
          path: string
          rdo_id: string
        }
        Update: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          id?: string
          obra_id?: string
          path?: string
          rdo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_rdo_foto_campo_account_id_fkey"
            columns: ["campo_account_id"]
            isOneToOne: false
            referencedRelation: "campo_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_foto_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_foto_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_foto_rdo_id_fkey"
            columns: ["rdo_id"]
            isOneToOne: false
            referencedRelation: "obra_rdo"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_rdo_impedimento: {
        Row: {
          campo_account_id: string | null
          created_at: string
          created_by: string | null
          descricao: string
          empresa_id: string
          id: string
          rdo_id: string
          tipo: string
        }
        Insert: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          descricao: string
          empresa_id: string
          id?: string
          rdo_id: string
          tipo: string
        }
        Update: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string
          empresa_id?: string
          id?: string
          rdo_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_rdo_impedimento_campo_account_id_fkey"
            columns: ["campo_account_id"]
            isOneToOne: false
            referencedRelation: "campo_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_impedimento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_impedimento_rdo_id_fkey"
            columns: ["rdo_id"]
            isOneToOne: false
            referencedRelation: "obra_rdo"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_rdo_medicao: {
        Row: {
          campo_account_id: string | null
          created_at: string
          created_by: string | null
          empresa_id: string
          id: string
          item: string
          obra_id: string
          quantidade: number
          rdo_id: string
          unidade: string
        }
        Insert: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id: string
          id?: string
          item: string
          obra_id: string
          quantidade: number
          rdo_id: string
          unidade: string
        }
        Update: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          id?: string
          item?: string
          obra_id?: string
          quantidade?: number
          rdo_id?: string
          unidade?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_rdo_medicao_campo_account_id_fkey"
            columns: ["campo_account_id"]
            isOneToOne: false
            referencedRelation: "campo_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_medicao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_medicao_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_medicao_rdo_id_fkey"
            columns: ["rdo_id"]
            isOneToOne: false
            referencedRelation: "obra_rdo"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_rdo_tarefa: {
        Row: {
          campo_account_id: string | null
          created_at: string
          created_by: string | null
          empresa_id: string
          id: string
          observacao: string | null
          rdo_id: string
          resultado: string
          tarefa_id: string
        }
        Insert: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id: string
          id?: string
          observacao?: string | null
          rdo_id: string
          resultado: string
          tarefa_id: string
        }
        Update: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          id?: string
          observacao?: string | null
          rdo_id?: string
          resultado?: string
          tarefa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_rdo_tarefa_campo_account_id_fkey"
            columns: ["campo_account_id"]
            isOneToOne: false
            referencedRelation: "campo_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_tarefa_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_tarefa_rdo_id_fkey"
            columns: ["rdo_id"]
            isOneToOne: false
            referencedRelation: "obra_rdo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_tarefa_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "tarefas"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_rdo_visita: {
        Row: {
          campo_account_id: string | null
          created_at: string
          created_by: string | null
          empresa_id: string
          fornecedor_id: string | null
          fornecedor_nome: string | null
          id: string
          observacao: string | null
          rdo_id: string
        }
        Insert: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id: string
          fornecedor_id?: string | null
          fornecedor_nome?: string | null
          id?: string
          observacao?: string | null
          rdo_id: string
        }
        Update: {
          campo_account_id?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          fornecedor_id?: string | null
          fornecedor_nome?: string | null
          id?: string
          observacao?: string | null
          rdo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_rdo_visita_campo_account_id_fkey"
            columns: ["campo_account_id"]
            isOneToOne: false
            referencedRelation: "campo_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_visita_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_visita_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_rdo_visita_rdo_id_fkey"
            columns: ["rdo_id"]
            isOneToOne: false
            referencedRelation: "obra_rdo"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_registro: {
        Row: {
          antes_fechar_id: string | null
          atualizado_em: string
          audio_apagado_em: string | null
          audio_duracao_s: number | null
          audio_path: string | null
          autor_campo_account_id: string | null
          autor_nome: string
          autor_user_id: string | null
          client_id: string
          criado_em: string
          data_registro: string
          empresa_id: string
          erro: string | null
          extraido: Json
          fotos: string[]
          id: string
          obra_id: string
          rdo_id: string | null
          status: string
          texto_bruto: string | null
          texto_organizado: string | null
          tipo: string
          visivel_cliente: boolean
        }
        Insert: {
          antes_fechar_id?: string | null
          atualizado_em?: string
          audio_apagado_em?: string | null
          audio_duracao_s?: number | null
          audio_path?: string | null
          autor_campo_account_id?: string | null
          autor_nome: string
          autor_user_id?: string | null
          client_id: string
          criado_em?: string
          data_registro: string
          empresa_id: string
          erro?: string | null
          extraido?: Json
          fotos?: string[]
          id?: string
          obra_id: string
          rdo_id?: string | null
          status?: string
          texto_bruto?: string | null
          texto_organizado?: string | null
          tipo: string
          visivel_cliente?: boolean
        }
        Update: {
          antes_fechar_id?: string | null
          atualizado_em?: string
          audio_apagado_em?: string | null
          audio_duracao_s?: number | null
          audio_path?: string | null
          autor_campo_account_id?: string | null
          autor_nome?: string
          autor_user_id?: string | null
          client_id?: string
          criado_em?: string
          data_registro?: string
          empresa_id?: string
          erro?: string | null
          extraido?: Json
          fotos?: string[]
          id?: string
          obra_id?: string
          rdo_id?: string | null
          status?: string
          texto_bruto?: string | null
          texto_organizado?: string | null
          tipo?: string
          visivel_cliente?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "obra_registro_antes_fechar_fk"
            columns: ["antes_fechar_id", "obra_id"]
            isOneToOne: false
            referencedRelation: "obra_antes_fechar"
            referencedColumns: ["id", "obra_id"]
          },
          {
            foreignKeyName: "obra_registro_autor_campo_account_id_fkey"
            columns: ["autor_campo_account_id"]
            isOneToOne: false
            referencedRelation: "campo_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_registro_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_registro_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_registro_rdo_id_fkey"
            columns: ["rdo_id"]
            isOneToOne: false
            referencedRelation: "obra_rdo"
            referencedColumns: ["id"]
          },
        ]
      }
      obra_resumo_semana: {
        Row: {
          empresa_id: string
          fonte_hash: string
          gerado_em: string
          obra_id: string
          texto: string
        }
        Insert: {
          empresa_id: string
          fonte_hash: string
          gerado_em?: string
          obra_id: string
          texto: string
        }
        Update: {
          empresa_id?: string
          fonte_hash?: string
          gerado_em?: string
          obra_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "obra_resumo_semana_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obra_resumo_semana_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: true
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
        ]
      }
      obras: {
        Row: {
          cep: string | null
          cidade: string | null
          cliente_id: string | null
          created_at: string
          created_by: string
          data_fim_prevista: string | null
          data_fim_real: string | null
          data_inicio_prevista: string | null
          data_inicio_real: string | null
          deleted_at: string | null
          empresa_id: string
          fluxo_obra_id: string | null
          id: string
          latitude: number | null
          localizacao: string | null
          longitude: number | null
          modelo_cobranca: string
          nome: string
          observacoes: string | null
          placa_data: string | null
          placa_status: string
          projeto_id: string | null
          responsavel_id: string | null
          status: string
          taxa_administracao_pct: number
          updated_at: string
          updated_by: string | null
          visivel_portal: boolean
        }
        Insert: {
          cep?: string | null
          cidade?: string | null
          cliente_id?: string | null
          created_at?: string
          created_by?: string
          data_fim_prevista?: string | null
          data_fim_real?: string | null
          data_inicio_prevista?: string | null
          data_inicio_real?: string | null
          deleted_at?: string | null
          empresa_id: string
          fluxo_obra_id?: string | null
          id?: string
          latitude?: number | null
          localizacao?: string | null
          longitude?: number | null
          modelo_cobranca?: string
          nome: string
          observacoes?: string | null
          placa_data?: string | null
          placa_status?: string
          projeto_id?: string | null
          responsavel_id?: string | null
          status?: string
          taxa_administracao_pct?: number
          updated_at?: string
          updated_by?: string | null
          visivel_portal?: boolean
        }
        Update: {
          cep?: string | null
          cidade?: string | null
          cliente_id?: string | null
          created_at?: string
          created_by?: string
          data_fim_prevista?: string | null
          data_fim_real?: string | null
          data_inicio_prevista?: string | null
          data_inicio_real?: string | null
          deleted_at?: string | null
          empresa_id?: string
          fluxo_obra_id?: string | null
          id?: string
          latitude?: number | null
          localizacao?: string | null
          longitude?: number | null
          modelo_cobranca?: string
          nome?: string
          observacoes?: string | null
          placa_data?: string | null
          placa_status?: string
          projeto_id?: string | null
          responsavel_id?: string | null
          status?: string
          taxa_administracao_pct?: number
          updated_at?: string
          updated_by?: string | null
          visivel_portal?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "obras_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obras_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obras_fluxo_obra_id_fkey"
            columns: ["fluxo_obra_id"]
            isOneToOne: false
            referencedRelation: "fluxos_obra"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obras_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obras_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obras_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obras_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "obras_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
        ]
      }
      onboarding_respostas: {
        Row: {
          concluido_em: string | null
          contexto: Json
          created_at: string
          dor_principal: string | null
          dores: string[]
          empresa_id: string
          etapa_atual: number
          id: string
          texto_livre: string | null
          updated_at: string
          user_id: string
          versao: number
        }
        Insert: {
          concluido_em?: string | null
          contexto?: Json
          created_at?: string
          dor_principal?: string | null
          dores?: string[]
          empresa_id: string
          etapa_atual?: number
          id?: string
          texto_livre?: string | null
          updated_at?: string
          user_id: string
          versao?: number
        }
        Update: {
          concluido_em?: string | null
          contexto?: Json
          created_at?: string
          dor_principal?: string | null
          dores?: string[]
          empresa_id?: string
          etapa_atual?: number
          id?: string
          texto_livre?: string | null
          updated_at?: string
          user_id?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_respostas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_acoes: {
        Row: {
          agente_id: string
          chave: string | null
          created_at: string
          decidida_em: string | null
          editada: boolean
          empresa_id: string | null
          evidencia: Json
          execucao_id: string | null
          executada_em: string | null
          id: string
          motivo_descarte: string | null
          prazo: string | null
          prioridade: number
          rascunho: Json | null
          resultado: Json | null
          status: string
          tipo: string
          titulo: string
        }
        Insert: {
          agente_id: string
          chave?: string | null
          created_at?: string
          decidida_em?: string | null
          editada?: boolean
          empresa_id?: string | null
          evidencia: Json
          execucao_id?: string | null
          executada_em?: string | null
          id?: string
          motivo_descarte?: string | null
          prazo?: string | null
          prioridade?: number
          rascunho?: Json | null
          resultado?: Json | null
          status?: string
          tipo: string
          titulo: string
        }
        Update: {
          agente_id?: string
          chave?: string | null
          created_at?: string
          decidida_em?: string | null
          editada?: boolean
          empresa_id?: string | null
          evidencia?: Json
          execucao_id?: string | null
          executada_em?: string | null
          id?: string
          motivo_descarte?: string | null
          prazo?: string | null
          prioridade?: number
          rascunho?: Json | null
          resultado?: Json | null
          status?: string
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_acoes_agente_id_fkey"
            columns: ["agente_id"]
            isOneToOne: false
            referencedRelation: "ops_agentes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ops_acoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ops_acoes_execucao_id_fkey"
            columns: ["execucao_id"]
            isOneToOne: false
            referencedRelation: "ops_execucoes"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_agentes: {
        Row: {
          ativo: boolean
          autonomia: Json
          created_at: string
          cron: string | null
          fase: number
          id: string
          missao: string
          modelo: string | null
          nome: string
          ordem: number
          teto_mensal_brl: number | null
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          autonomia?: Json
          created_at?: string
          cron?: string | null
          fase: number
          id: string
          missao: string
          modelo?: string | null
          nome: string
          ordem: number
          teto_mensal_brl?: number | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          autonomia?: Json
          created_at?: string
          cron?: string | null
          fase?: number
          id?: string
          missao?: string
          modelo?: string | null
          nome?: string
          ordem?: number
          teto_mensal_brl?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      ops_execucoes: {
        Row: {
          agente_id: string
          briefing: Json | null
          custo_usd: number | null
          descartes: Json | null
          erro: string | null
          fim: string | null
          gatilho: string
          id: string
          inicio: string
          sinais: Json | null
          status: string
          tokens_in: number | null
          tokens_out: number | null
        }
        Insert: {
          agente_id: string
          briefing?: Json | null
          custo_usd?: number | null
          descartes?: Json | null
          erro?: string | null
          fim?: string | null
          gatilho: string
          id?: string
          inicio?: string
          sinais?: Json | null
          status?: string
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Update: {
          agente_id?: string
          briefing?: Json | null
          custo_usd?: number | null
          descartes?: Json | null
          erro?: string | null
          fim?: string | null
          gatilho?: string
          id?: string
          inicio?: string
          sinais?: Json | null
          status?: string
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ops_execucoes_agente_id_fkey"
            columns: ["agente_id"]
            isOneToOne: false
            referencedRelation: "ops_agentes"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_metricas_diarias: {
        Row: {
          chave: string
          data: string
          dimensao: string
          fonte: string
          recebido_em: string
          valor: number
        }
        Insert: {
          chave: string
          data: string
          dimensao?: string
          fonte: string
          recebido_em?: string
          valor: number
        }
        Update: {
          chave?: string
          data?: string
          dimensao?: string
          fonte?: string
          recebido_em?: string
          valor?: number
        }
        Relationships: []
      }
      orcamento_versoes: {
        Row: {
          created_at: string | null
          criado_por: string | null
          dados: Json
          empresa_id: string
          id: string
          motivo: string | null
          projeto_id: string
          versao: number
        }
        Insert: {
          created_at?: string | null
          criado_por?: string | null
          dados: Json
          empresa_id: string
          id?: string
          motivo?: string | null
          projeto_id: string
          versao?: number
        }
        Update: {
          created_at?: string | null
          criado_por?: string | null
          dados?: Json
          empresa_id?: string
          id?: string
          motivo?: string | null
          projeto_id?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "orcamento_versoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orcamento_versoes_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orcamento_versoes_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      pagamentos_informados: {
        Row: {
          baixa_id: string | null
          cliente_avisado_status: string | null
          cliente_id: string
          comprovante_nome: string
          comprovante_path: string
          created_at: string
          data_pagamento: string
          decidido_em: string | null
          decidido_por: string | null
          empresa_id: string
          id: string
          informado_por_nome: string
          motivo_recusa: string | null
          observacao: string | null
          receita_id: string
          status: string
        }
        Insert: {
          baixa_id?: string | null
          cliente_avisado_status?: string | null
          cliente_id: string
          comprovante_nome: string
          comprovante_path: string
          created_at?: string
          data_pagamento: string
          decidido_em?: string | null
          decidido_por?: string | null
          empresa_id: string
          id?: string
          informado_por_nome: string
          motivo_recusa?: string | null
          observacao?: string | null
          receita_id: string
          status?: string
        }
        Update: {
          baixa_id?: string | null
          cliente_avisado_status?: string | null
          cliente_id?: string
          comprovante_nome?: string
          comprovante_path?: string
          created_at?: string
          data_pagamento?: string
          decidido_em?: string | null
          decidido_por?: string | null
          empresa_id?: string
          id?: string
          informado_por_nome?: string
          motivo_recusa?: string | null
          observacao?: string | null
          receita_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "pagamentos_informados_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_informados_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_informados_receita_id_fkey"
            columns: ["receita_id"]
            isOneToOne: false
            referencedRelation: "receitas"
            referencedColumns: ["id"]
          },
        ]
      }
      pesquisas_satisfacao: {
        Row: {
          comentario: string | null
          created_at: string
          created_by: string
          dispensou: boolean
          empresa_id: string | null
          fluxo: string | null
          id: string
          nota: number | null
          rota: string | null
          tipo: string
        }
        Insert: {
          comentario?: string | null
          created_at?: string
          created_by?: string
          dispensou?: boolean
          empresa_id?: string | null
          fluxo?: string | null
          id?: string
          nota?: number | null
          rota?: string | null
          tipo: string
        }
        Update: {
          comentario?: string | null
          created_at?: string
          created_by?: string
          dispensou?: boolean
          empresa_id?: string | null
          fluxo?: string | null
          id?: string
          nota?: number | null
          rota?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "pesquisas_satisfacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      pessoas: {
        Row: {
          cargo: string | null
          chaves_pix: Json | null
          cnpj: string | null
          contas_bancarias: Json | null
          cpf: string | null
          created_at: string | null
          created_by: string | null
          data_admissao: string | null
          data_demissao: string | null
          data_nascimento: string | null
          deleted_at: string | null
          email: string
          empresa_id: string
          endereco: string | null
          horas_semanais: number | null
          id: string
          nome: string
          percentual_producao: number | null
          pis_nit: string | null
          primeiro_nome: string
          profile_id: string | null
          razao_social: string | null
          rg: string | null
          salario_fixo: number | null
          sobrenome: string
          status: string
          telefone: string | null
          tipo_contrato: string | null
          updated_at: string | null
          updated_by: string | null
          valor_m2: number | null
        }
        Insert: {
          cargo?: string | null
          chaves_pix?: Json | null
          cnpj?: string | null
          contas_bancarias?: Json | null
          cpf?: string | null
          created_at?: string | null
          created_by?: string | null
          data_admissao?: string | null
          data_demissao?: string | null
          data_nascimento?: string | null
          deleted_at?: string | null
          email: string
          empresa_id: string
          endereco?: string | null
          horas_semanais?: number | null
          id?: string
          nome: string
          percentual_producao?: number | null
          pis_nit?: string | null
          primeiro_nome: string
          profile_id?: string | null
          razao_social?: string | null
          rg?: string | null
          salario_fixo?: number | null
          sobrenome: string
          status?: string
          telefone?: string | null
          tipo_contrato?: string | null
          updated_at?: string | null
          updated_by?: string | null
          valor_m2?: number | null
        }
        Update: {
          cargo?: string | null
          chaves_pix?: Json | null
          cnpj?: string | null
          contas_bancarias?: Json | null
          cpf?: string | null
          created_at?: string | null
          created_by?: string | null
          data_admissao?: string | null
          data_demissao?: string | null
          data_nascimento?: string | null
          deleted_at?: string | null
          email?: string
          empresa_id?: string
          endereco?: string | null
          horas_semanais?: number | null
          id?: string
          nome?: string
          percentual_producao?: number | null
          pis_nit?: string | null
          primeiro_nome?: string
          profile_id?: string | null
          razao_social?: string | null
          rg?: string | null
          salario_fixo?: number | null
          sobrenome?: string
          status?: string
          telefone?: string | null
          tipo_contrato?: string | null
          updated_at?: string | null
          updated_by?: string | null
          valor_m2?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pessoas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      pilar_checkout_webhook_logs: {
        Row: {
          asaas_payment_id: string | null
          asaas_subscription_id: string | null
          created_at: string
          error: string | null
          event: string
          id: string
          payload: Json | null
          pending_signup_id: string | null
          processed: boolean
          subscription_id: string | null
        }
        Insert: {
          asaas_payment_id?: string | null
          asaas_subscription_id?: string | null
          created_at?: string
          error?: string | null
          event: string
          id?: string
          payload?: Json | null
          pending_signup_id?: string | null
          processed?: boolean
          subscription_id?: string | null
        }
        Update: {
          asaas_payment_id?: string | null
          asaas_subscription_id?: string | null
          created_at?: string
          error?: string | null
          event?: string
          id?: string
          payload?: Json | null
          pending_signup_id?: string | null
          processed?: boolean
          subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pilar_checkout_webhook_logs_pending_signup_id_fkey"
            columns: ["pending_signup_id"]
            isOneToOne: false
            referencedRelation: "pilar_pending_signups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilar_checkout_webhook_logs_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "pilar_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      pilar_pending_signups: {
        Row: {
          activated_at: string | null
          asaas_customer_id: string | null
          asaas_payment_id: string | null
          asaas_pix_authorization_id: string | null
          asaas_subscription_id: string | null
          billing_cycle: string
          billing_type: string
          canal: string | null
          checkout_session_token: string
          company_name: string
          cpf_cnpj: string
          created_at: string
          email: string
          empresa_owner_pending_id: string | null
          id: string
          invite_dispatched_at: string | null
          nome: string
          origem: Json | null
          paid_at: string | null
          payment_metadata: Json | null
          payment_status: string
          plan_id: string
          telefone: string | null
          updated_at: string
        }
        Insert: {
          activated_at?: string | null
          asaas_customer_id?: string | null
          asaas_payment_id?: string | null
          asaas_pix_authorization_id?: string | null
          asaas_subscription_id?: string | null
          billing_cycle?: string
          billing_type: string
          canal?: string | null
          checkout_session_token?: string
          company_name: string
          cpf_cnpj: string
          created_at?: string
          email: string
          empresa_owner_pending_id?: string | null
          id?: string
          invite_dispatched_at?: string | null
          nome: string
          origem?: Json | null
          paid_at?: string | null
          payment_metadata?: Json | null
          payment_status?: string
          plan_id: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          asaas_customer_id?: string | null
          asaas_payment_id?: string | null
          asaas_pix_authorization_id?: string | null
          asaas_subscription_id?: string | null
          billing_cycle?: string
          billing_type?: string
          canal?: string | null
          checkout_session_token?: string
          company_name?: string
          cpf_cnpj?: string
          created_at?: string
          email?: string
          empresa_owner_pending_id?: string | null
          id?: string
          invite_dispatched_at?: string | null
          nome?: string
          origem?: Json | null
          paid_at?: string | null
          payment_metadata?: Json | null
          payment_status?: string
          plan_id?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pilar_pending_signups_empresa_owner_pending_id_fkey"
            columns: ["empresa_owner_pending_id"]
            isOneToOne: false
            referencedRelation: "empresa_owners_pending"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilar_pending_signups_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "pilar_subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      pilar_subscription_plans: {
        Row: {
          ativo: boolean
          created_at: string
          descricao: string | null
          destaque: boolean
          features: Json
          id: string
          max_leads: number | null
          max_obras: number | null
          max_projetos: number | null
          max_usuarios: number | null
          nome: string
          ordem: number
          preco_anual: number | null
          preco_mensal: number
          slug: string
          tokens_mensais: number | null
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          destaque?: boolean
          features?: Json
          id?: string
          max_leads?: number | null
          max_obras?: number | null
          max_projetos?: number | null
          max_usuarios?: number | null
          nome: string
          ordem?: number
          preco_anual?: number | null
          preco_mensal: number
          slug: string
          tokens_mensais?: number | null
        }
        Update: {
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          destaque?: boolean
          features?: Json
          id?: string
          max_leads?: number | null
          max_obras?: number | null
          max_projetos?: number | null
          max_usuarios?: number | null
          nome?: string
          ordem?: number
          preco_anual?: number | null
          preco_mensal?: number
          slug?: string
          tokens_mensais?: number | null
        }
        Relationships: []
      }
      pilar_subscriptions: {
        Row: {
          asaas_credit_card_brand: string | null
          asaas_credit_card_last4: string | null
          asaas_credit_card_token: string | null
          asaas_customer_id: string | null
          asaas_subscription_id: string | null
          billing_cycle: string | null
          billing_type: string | null
          canceled_at: string | null
          cartao_cadastrado: boolean | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          empresa_id: string
          id: string
          pending_signup_id: string | null
          plan_id: string
          status: string
          trial_ends_at: string | null
          trial_estendido_em: string | null
          trial_estendido_motivo: string | null
          trial_estendido_por: string | null
          trial_warning_1d_sent_at: string | null
          trial_warning_3d_sent_at: string | null
          trial_warning_7d_sent_at: string | null
          updated_at: string
        }
        Insert: {
          asaas_credit_card_brand?: string | null
          asaas_credit_card_last4?: string | null
          asaas_credit_card_token?: string | null
          asaas_customer_id?: string | null
          asaas_subscription_id?: string | null
          billing_cycle?: string | null
          billing_type?: string | null
          canceled_at?: string | null
          cartao_cadastrado?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          empresa_id: string
          id?: string
          pending_signup_id?: string | null
          plan_id: string
          status?: string
          trial_ends_at?: string | null
          trial_estendido_em?: string | null
          trial_estendido_motivo?: string | null
          trial_estendido_por?: string | null
          trial_warning_1d_sent_at?: string | null
          trial_warning_3d_sent_at?: string | null
          trial_warning_7d_sent_at?: string | null
          updated_at?: string
        }
        Update: {
          asaas_credit_card_brand?: string | null
          asaas_credit_card_last4?: string | null
          asaas_credit_card_token?: string | null
          asaas_customer_id?: string | null
          asaas_subscription_id?: string | null
          billing_cycle?: string | null
          billing_type?: string | null
          canceled_at?: string | null
          cartao_cadastrado?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          empresa_id?: string
          id?: string
          pending_signup_id?: string | null
          plan_id?: string
          status?: string
          trial_ends_at?: string | null
          trial_estendido_em?: string | null
          trial_estendido_motivo?: string | null
          trial_estendido_por?: string | null
          trial_warning_1d_sent_at?: string | null
          trial_warning_3d_sent_at?: string | null
          trial_warning_7d_sent_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pilar_subscriptions_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilar_subscriptions_pending_signup_id_fkey"
            columns: ["pending_signup_id"]
            isOneToOne: false
            referencedRelation: "pilar_pending_signups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilar_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "pilar_subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      pilar_token_pack_purchases: {
        Row: {
          asaas_payment_id: string | null
          billing_type: string
          created_at: string
          empresa_id: string
          id: string
          paid_at: string | null
          payment_metadata: Json | null
          quantidade_pacotes: number
          status: string
          tier_id: string | null
          tokens_pacote: number
          user_id: string | null
          valor_centavos: number
        }
        Insert: {
          asaas_payment_id?: string | null
          billing_type: string
          created_at?: string
          empresa_id: string
          id?: string
          paid_at?: string | null
          payment_metadata?: Json | null
          quantidade_pacotes: number
          status?: string
          tier_id?: string | null
          tokens_pacote?: number
          user_id?: string | null
          valor_centavos: number
        }
        Update: {
          asaas_payment_id?: string | null
          billing_type?: string
          created_at?: string
          empresa_id?: string
          id?: string
          paid_at?: string | null
          payment_metadata?: Json | null
          quantidade_pacotes?: number
          status?: string
          tier_id?: string | null
          tokens_pacote?: number
          user_id?: string | null
          valor_centavos?: number
        }
        Relationships: [
          {
            foreignKeyName: "pilar_token_pack_purchases_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      plataforma_comunicados: {
        Row: {
          created_at: string
          created_by: string | null
          empresa_id: string | null
          encerrado_em: string | null
          fim: string | null
          formato: string
          id: string
          inicio: string
          link_rotulo: string | null
          link_url: string | null
          mensagem: string
          plano_slug: string | null
          so_admins: boolean
          titulo: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          empresa_id?: string | null
          encerrado_em?: string | null
          fim?: string | null
          formato?: string
          id?: string
          inicio?: string
          link_rotulo?: string | null
          link_url?: string | null
          mensagem: string
          plano_slug?: string | null
          so_admins?: boolean
          titulo: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          empresa_id?: string | null
          encerrado_em?: string | null
          fim?: string | null
          formato?: string
          id?: string
          inicio?: string
          link_rotulo?: string | null
          link_url?: string | null
          mensagem?: string
          plano_slug?: string | null
          so_admins?: boolean
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "plataforma_comunicados_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      plataforma_comunicados_dispensas: {
        Row: {
          comunicado_id: string
          dispensado_em: string
          user_id: string
        }
        Insert: {
          comunicado_id: string
          dispensado_em?: string
          user_id: string
        }
        Update: {
          comunicado_id?: string
          dispensado_em?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plataforma_comunicados_dispensas_comunicado_id_fkey"
            columns: ["comunicado_id"]
            isOneToOne: false
            referencedRelation: "plataforma_comunicados"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          cadastro_aberto: boolean
          exigir_mfa_ultra_admin: boolean
          id: string
          trial_ai_daily_cap_tokens: number
          trial_dias: number
          trial_tokens_bronze: number
          updated_at: string
        }
        Insert: {
          cadastro_aberto?: boolean
          exigir_mfa_ultra_admin?: boolean
          id?: string
          trial_ai_daily_cap_tokens?: number
          trial_dias?: number
          trial_tokens_bronze?: number
          updated_at?: string
        }
        Update: {
          cadastro_aberto?: boolean
          exigir_mfa_ultra_admin?: boolean
          id?: string
          trial_ai_daily_cap_tokens?: number
          trial_dias?: number
          trial_tokens_bronze?: number
          updated_at?: string
        }
        Relationships: []
      }
      portal_download_logs: {
        Row: {
          arquivo_path: string | null
          cliente_id: string | null
          created_at: string
          empresa_id: string
          entrega_id: string | null
          id: string
          ip: string | null
          user_agent: string | null
        }
        Insert: {
          arquivo_path?: string | null
          cliente_id?: string | null
          created_at?: string
          empresa_id: string
          entrega_id?: string | null
          id?: string
          ip?: string | null
          user_agent?: string | null
        }
        Update: {
          arquivo_path?: string | null
          cliente_id?: string | null
          created_at?: string
          empresa_id?: string
          entrega_id?: string | null
          id?: string
          ip?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_download_logs_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_download_logs_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_entregas: {
        Row: {
          aprovado_ip: unknown
          aprovado_user_agent: string | null
          created_at: string | null
          created_by: string | null
          descricao: string | null
          drive_url: string | null
          empresa_id: string
          id: string
          numero_revisao: number | null
          obra_id: string | null
          projeto_disciplina_id: string | null
          projeto_id: string | null
          respondido_cliente_id: string | null
          respondido_em: string | null
          resposta_cliente: string | null
          revisao_anterior_id: string | null
          status: string | null
          tipo: string | null
          titulo: string
          updated_at: string | null
        }
        Insert: {
          aprovado_ip?: unknown
          aprovado_user_agent?: string | null
          created_at?: string | null
          created_by?: string | null
          descricao?: string | null
          drive_url?: string | null
          empresa_id: string
          id?: string
          numero_revisao?: number | null
          obra_id?: string | null
          projeto_disciplina_id?: string | null
          projeto_id?: string | null
          respondido_cliente_id?: string | null
          respondido_em?: string | null
          resposta_cliente?: string | null
          revisao_anterior_id?: string | null
          status?: string | null
          tipo?: string | null
          titulo: string
          updated_at?: string | null
        }
        Update: {
          aprovado_ip?: unknown
          aprovado_user_agent?: string | null
          created_at?: string | null
          created_by?: string | null
          descricao?: string | null
          drive_url?: string | null
          empresa_id?: string
          id?: string
          numero_revisao?: number | null
          obra_id?: string | null
          projeto_disciplina_id?: string | null
          projeto_id?: string | null
          respondido_cliente_id?: string | null
          respondido_em?: string | null
          resposta_cliente?: string | null
          revisao_anterior_id?: string | null
          status?: string | null
          tipo?: string | null
          titulo?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_entregas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_entregas_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_entregas_projeto_disciplina_id_fkey"
            columns: ["projeto_disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_entregas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_entregas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_entregas_revisao_anterior_id_fkey"
            columns: ["revisao_anterior_id"]
            isOneToOne: false
            referencedRelation: "portal_entregas"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_mensagens: {
        Row: {
          autor_nome: string
          autor_profile_id: string | null
          autor_tipo: string
          created_at: string
          empresa_id: string
          entrega_id: string | null
          id: string
          interna: boolean
          lida_pela_equipe_em: string | null
          lida_pelo_cliente_em: string | null
          obra_id: string | null
          projeto_id: string | null
          texto: string
        }
        Insert: {
          autor_nome: string
          autor_profile_id?: string | null
          autor_tipo: string
          created_at?: string
          empresa_id: string
          entrega_id?: string | null
          id?: string
          interna?: boolean
          lida_pela_equipe_em?: string | null
          lida_pelo_cliente_em?: string | null
          obra_id?: string | null
          projeto_id?: string | null
          texto: string
        }
        Update: {
          autor_nome?: string
          autor_profile_id?: string | null
          autor_tipo?: string
          created_at?: string
          empresa_id?: string
          entrega_id?: string | null
          id?: string
          interna?: boolean
          lida_pela_equipe_em?: string | null
          lida_pelo_cliente_em?: string | null
          obra_id?: string | null
          projeto_id?: string | null
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_mensagens_autor_profile_id_fkey"
            columns: ["autor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_mensagens_autor_profile_id_fkey"
            columns: ["autor_profile_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "portal_mensagens_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_mensagens_entrega_id_fkey"
            columns: ["entrega_id"]
            isOneToOne: false
            referencedRelation: "portal_entregas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_mensagens_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_mensagens_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_mensagens_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      product_release_itens: {
        Row: {
          commit_sha: string | null
          criado_em: string
          feedback_ids: string[]
          id: string
          impacto: string
          modulo: string | null
          ordem: number
          release_id: string
          texto: string
        }
        Insert: {
          commit_sha?: string | null
          criado_em?: string
          feedback_ids?: string[]
          id?: string
          impacto: string
          modulo?: string | null
          ordem?: number
          release_id: string
          texto: string
        }
        Update: {
          commit_sha?: string | null
          criado_em?: string
          feedback_ids?: string[]
          id?: string
          impacto?: string
          modulo?: string | null
          ordem?: number
          release_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_release_itens_release_id_fkey"
            columns: ["release_id"]
            isOneToOne: false
            referencedRelation: "product_releases"
            referencedColumns: ["id"]
          },
        ]
      }
      product_release_vistas: {
        Row: {
          user_id: string
          visto_ate: string
        }
        Insert: {
          user_id: string
          visto_ate?: string
        }
        Update: {
          user_id?: string
          visto_ate?: string
        }
        Relationships: []
      }
      product_releases: {
        Row: {
          criada_em: string
          id: string
          publicada_em: string | null
          publicada_por: string | null
          sha: string | null
          titulo: string
          versao: string | null
        }
        Insert: {
          criada_em?: string
          id?: string
          publicada_em?: string | null
          publicada_por?: string | null
          sha?: string | null
          titulo: string
          versao?: string | null
        }
        Update: {
          criada_em?: string
          id?: string
          publicada_em?: string | null
          publicada_por?: string | null
          sha?: string | null
          titulo?: string
          versao?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          contato: string | null
          created_at: string | null
          created_by: string | null
          desativado_em: string | null
          email: string
          empresa_id: string
          equipe_delegado: boolean
          financeiro_delegado: boolean
          first_name: string
          funcao: string | null
          id: string
          last_name: string
          linkedin_url: string | null
          metas_delegado: boolean
          modulos_ocultos: string[]
          nome: string | null
          onboarding_completed: boolean | null
          onboarding_state: Json
          painel_layout: Json
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          avatar_url?: string | null
          contato?: string | null
          created_at?: string | null
          created_by?: string | null
          desativado_em?: string | null
          email: string
          empresa_id: string
          equipe_delegado?: boolean
          financeiro_delegado?: boolean
          first_name?: string
          funcao?: string | null
          id: string
          last_name?: string
          linkedin_url?: string | null
          metas_delegado?: boolean
          modulos_ocultos?: string[]
          nome?: string | null
          onboarding_completed?: boolean | null
          onboarding_state?: Json
          painel_layout?: Json
          role?: Database["public"]["Enums"]["user_role"] | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          avatar_url?: string | null
          contato?: string | null
          created_at?: string | null
          created_by?: string | null
          desativado_em?: string | null
          email?: string
          empresa_id?: string
          equipe_delegado?: boolean
          financeiro_delegado?: boolean
          first_name?: string
          funcao?: string | null
          id?: string
          last_name?: string
          linkedin_url?: string | null
          metas_delegado?: boolean
          modulos_ocultos?: string[]
          nome?: string | null
          onboarding_completed?: boolean | null
          onboarding_state?: Json
          painel_layout?: Json
          role?: Database["public"]["Enums"]["user_role"] | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      projeto_ata_itens: {
        Row: {
          apontamento_id: string | null
          ata_id: string
          categoria: string | null
          decidido_em: string | null
          decidido_por: string | null
          disciplinas: string[]
          empresa_id: string
          id: string
          ordem: number
          parecido_id: string | null
          prazo: string | null
          prioridade: string | null
          responsavel_id: string | null
          situacao: string
          tipo: string
          titulo: string
          trecho: string
        }
        Insert: {
          apontamento_id?: string | null
          ata_id: string
          categoria?: string | null
          decidido_em?: string | null
          decidido_por?: string | null
          disciplinas?: string[]
          empresa_id: string
          id?: string
          ordem: number
          parecido_id?: string | null
          prazo?: string | null
          prioridade?: string | null
          responsavel_id?: string | null
          situacao?: string
          tipo: string
          titulo: string
          trecho: string
        }
        Update: {
          apontamento_id?: string | null
          ata_id?: string
          categoria?: string | null
          decidido_em?: string | null
          decidido_por?: string | null
          disciplinas?: string[]
          empresa_id?: string
          id?: string
          ordem?: number
          parecido_id?: string | null
          prazo?: string | null
          prioridade?: string | null
          responsavel_id?: string | null
          situacao?: string
          tipo?: string
          titulo?: string
          trecho?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_ata_itens_apontamento_id_fkey"
            columns: ["apontamento_id"]
            isOneToOne: false
            referencedRelation: "apontamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_ata_itens_ata_id_fkey"
            columns: ["ata_id"]
            isOneToOne: false
            referencedRelation: "projeto_atas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_ata_itens_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_ata_itens_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "projeto_ata_itens_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_ata_itens_parecido_id_fkey"
            columns: ["parecido_id"]
            isOneToOne: false
            referencedRelation: "apontamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_ata_itens_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_ata_itens_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_ata_itens_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
        ]
      }
      projeto_atas: {
        Row: {
          analisada_em: string | null
          criada_em: string
          criada_por: string | null
          data: string
          empresa_id: string
          id: string
          projeto_id: string
          texto: string
          titulo: string
        }
        Insert: {
          analisada_em?: string | null
          criada_em?: string
          criada_por?: string | null
          data: string
          empresa_id: string
          id?: string
          projeto_id: string
          texto: string
          titulo: string
        }
        Update: {
          analisada_em?: string | null
          criada_em?: string
          criada_por?: string | null
          data?: string
          empresa_id?: string
          id?: string
          projeto_id?: string
          texto?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_atas_criada_por_fkey"
            columns: ["criada_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_atas_criada_por_fkey"
            columns: ["criada_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "projeto_atas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_atas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_atas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      projeto_atualizacoes: {
        Row: {
          atualizada_em: string
          criada_em: string
          empresa_id: string
          id: string
          obra_id: string | null
          projeto_id: string | null
          publicada_em: string | null
          publicada_por: string | null
          publicada_por_nome: string | null
          retirada_em: string | null
          texto: string
          vista_em: string | null
        }
        Insert: {
          atualizada_em?: string
          criada_em?: string
          empresa_id: string
          id?: string
          obra_id?: string | null
          projeto_id?: string | null
          publicada_em?: string | null
          publicada_por?: string | null
          publicada_por_nome?: string | null
          retirada_em?: string | null
          texto: string
          vista_em?: string | null
        }
        Update: {
          atualizada_em?: string
          criada_em?: string
          empresa_id?: string
          id?: string
          obra_id?: string | null
          projeto_id?: string | null
          publicada_em?: string | null
          publicada_por?: string | null
          publicada_por_nome?: string | null
          retirada_em?: string | null
          texto?: string
          vista_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projeto_atualizacoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_atualizacoes_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_atualizacoes_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_atualizacoes_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_atualizacoes_publicada_por_fkey"
            columns: ["publicada_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_atualizacoes_publicada_por_fkey"
            columns: ["publicada_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      projeto_disciplina_checklist: {
        Row: {
          concluido: boolean
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          duracao_dias_uteis: number | null
          horas_estimadas: number | null
          id: string
          ordem: number
          projeto_disciplina_id: string
          texto: string
        }
        Insert: {
          concluido?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          duracao_dias_uteis?: number | null
          horas_estimadas?: number | null
          id?: string
          ordem?: number
          projeto_disciplina_id: string
          texto: string
        }
        Update: {
          concluido?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          duracao_dias_uteis?: number | null
          horas_estimadas?: number | null
          id?: string
          ordem?: number
          projeto_disciplina_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_disciplina_checklist_concluido_por_fkey"
            columns: ["concluido_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_checklist_concluido_por_fkey"
            columns: ["concluido_por"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_checklist_concluido_por_fkey"
            columns: ["concluido_por"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "projeto_disciplina_checklist_projeto_disciplina_id_fkey"
            columns: ["projeto_disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["id"]
          },
        ]
      }
      projeto_disciplina_checklist_responsaveis: {
        Row: {
          checklist_item_id: string
          created_at: string
          id: string
          pessoa_id: string
        }
        Insert: {
          checklist_item_id: string
          created_at?: string
          id?: string
          pessoa_id: string
        }
        Update: {
          checklist_item_id?: string
          created_at?: string
          id?: string
          pessoa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_disciplina_checklist_responsavei_checklist_item_id_fkey"
            columns: ["checklist_item_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplina_checklist"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_checklist_responsaveis_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_checklist_responsaveis_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_checklist_responsaveis_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
        ]
      }
      projeto_disciplina_pausas: {
        Row: {
          created_at: string
          id: string
          motivo: string
          pausado_em: string
          pausado_por: string | null
          projeto_disciplina_id: string
          projeto_pausa_id: string | null
          retomado_em: string | null
          retomado_por: string | null
          status_anterior: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          motivo: string
          pausado_em?: string
          pausado_por?: string | null
          projeto_disciplina_id: string
          projeto_pausa_id?: string | null
          retomado_em?: string | null
          retomado_por?: string | null
          status_anterior?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          motivo?: string
          pausado_em?: string
          pausado_por?: string | null
          projeto_disciplina_id?: string
          projeto_pausa_id?: string | null
          retomado_em?: string | null
          retomado_por?: string | null
          status_anterior?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projeto_disciplina_pausas_pausado_por_fkey"
            columns: ["pausado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_pausas_pausado_por_fkey"
            columns: ["pausado_por"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_pausas_pausado_por_fkey"
            columns: ["pausado_por"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "projeto_disciplina_pausas_projeto_disciplina_id_fkey"
            columns: ["projeto_disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_pausas_projeto_pausa_id_fkey"
            columns: ["projeto_pausa_id"]
            isOneToOne: false
            referencedRelation: "projeto_pausas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_pausas_retomado_por_fkey"
            columns: ["retomado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_pausas_retomado_por_fkey"
            columns: ["retomado_por"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_pausas_retomado_por_fkey"
            columns: ["retomado_por"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
        ]
      }
      projeto_disciplina_responsaveis: {
        Row: {
          id: string
          pessoa_id: string
          projeto_disciplina_id: string
        }
        Insert: {
          id?: string
          pessoa_id: string
          projeto_disciplina_id: string
        }
        Update: {
          id?: string
          pessoa_id?: string
          projeto_disciplina_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_disciplina_responsaveis_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_responsaveis_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_responsaveis_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "projeto_disciplina_responsaveis_projeto_disciplina_id_fkey"
            columns: ["projeto_disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["id"]
          },
        ]
      }
      projeto_disciplina_revisoes: {
        Row: {
          causa: string | null
          concluida_em: string | null
          concluida_por: string | null
          created_at: string
          id: string
          motivo: string
          projeto_disciplina_id: string
          registrada_por: string | null
          solicitada_em: string
        }
        Insert: {
          causa?: string | null
          concluida_em?: string | null
          concluida_por?: string | null
          created_at?: string
          id?: string
          motivo: string
          projeto_disciplina_id: string
          registrada_por?: string | null
          solicitada_em?: string
        }
        Update: {
          causa?: string | null
          concluida_em?: string | null
          concluida_por?: string | null
          created_at?: string
          id?: string
          motivo?: string
          projeto_disciplina_id?: string
          registrada_por?: string | null
          solicitada_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_disciplina_revisoes_concluida_por_fkey"
            columns: ["concluida_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_revisoes_concluida_por_fkey"
            columns: ["concluida_por"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_revisoes_concluida_por_fkey"
            columns: ["concluida_por"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "projeto_disciplina_revisoes_projeto_disciplina_id_fkey"
            columns: ["projeto_disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_revisoes_registrada_por_fkey"
            columns: ["registrada_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_revisoes_registrada_por_fkey"
            columns: ["registrada_por"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplina_revisoes_registrada_por_fkey"
            columns: ["registrada_por"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
        ]
      }
      projeto_disciplinas: {
        Row: {
          codigo: string | null
          comentarios: Json
          created_at: string | null
          custo_hora: number | null
          data_fim: string | null
          data_fim_base: string | null
          data_fim_real: string | null
          data_inicio: string | null
          descricao: string | null
          etapa_manual: boolean
          horas_estimadas: number | null
          horas_realizadas: number
          id: string
          justificativa_atraso: string | null
          labels: string[]
          links: Json
          nome: string
          observacoes: string | null
          ordem_etapa: number | null
          prestador_nome: string | null
          prioridade: string | null
          projeto_id: string
          revisoes_incluidas: number | null
          status: string | null
          tipo_execucao: string
          updated_at: string | null
        }
        Insert: {
          codigo?: string | null
          comentarios?: Json
          created_at?: string | null
          custo_hora?: number | null
          data_fim?: string | null
          data_fim_base?: string | null
          data_fim_real?: string | null
          data_inicio?: string | null
          descricao?: string | null
          etapa_manual?: boolean
          horas_estimadas?: number | null
          horas_realizadas?: number
          id?: string
          justificativa_atraso?: string | null
          labels?: string[]
          links?: Json
          nome: string
          observacoes?: string | null
          ordem_etapa?: number | null
          prestador_nome?: string | null
          prioridade?: string | null
          projeto_id: string
          revisoes_incluidas?: number | null
          status?: string | null
          tipo_execucao?: string
          updated_at?: string | null
        }
        Update: {
          codigo?: string | null
          comentarios?: Json
          created_at?: string | null
          custo_hora?: number | null
          data_fim?: string | null
          data_fim_base?: string | null
          data_fim_real?: string | null
          data_inicio?: string | null
          descricao?: string | null
          etapa_manual?: boolean
          horas_estimadas?: number | null
          horas_realizadas?: number
          id?: string
          justificativa_atraso?: string | null
          labels?: string[]
          links?: Json
          nome?: string
          observacoes?: string | null
          ordem_etapa?: number | null
          prestador_nome?: string | null
          prioridade?: string | null
          projeto_id?: string
          revisoes_incluidas?: number | null
          status?: string | null
          tipo_execucao?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projeto_disciplinas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_disciplinas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      projeto_etapas: {
        Row: {
          bucket: Database["public"]["Enums"]["status_projeto"]
          cor: string | null
          created_at: string
          empresa_id: string
          id: string
          nome: string
          ordem: number
        }
        Insert: {
          bucket?: Database["public"]["Enums"]["status_projeto"]
          cor?: string | null
          created_at?: string
          empresa_id: string
          id?: string
          nome: string
          ordem?: number
        }
        Update: {
          bucket?: Database["public"]["Enums"]["status_projeto"]
          cor?: string | null
          created_at?: string
          empresa_id?: string
          id?: string
          nome?: string
          ordem?: number
        }
        Relationships: [
          {
            foreignKeyName: "projeto_etapas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      projeto_marcos_cobranca: {
        Row: {
          created_at: string
          data_conclusao: string | null
          dias_para_pagar: number
          empresa_id: string
          id: string
          nome: string
          ordem: number
          percentual: number
          prazo_limite: string | null
          projeto_id: string
          receita_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          data_conclusao?: string | null
          dias_para_pagar?: number
          empresa_id: string
          id?: string
          nome: string
          ordem: number
          percentual: number
          prazo_limite?: string | null
          projeto_id: string
          receita_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          data_conclusao?: string | null
          dias_para_pagar?: number
          empresa_id?: string
          id?: string
          nome?: string
          ordem?: number
          percentual?: number
          prazo_limite?: string | null
          projeto_id?: string
          receita_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_marcos_cobranca_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_marcos_cobranca_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_marcos_cobranca_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_marcos_cobranca_receita_id_fkey"
            columns: ["receita_id"]
            isOneToOne: false
            referencedRelation: "receitas"
            referencedColumns: ["id"]
          },
        ]
      }
      projeto_orcamento_fases: {
        Row: {
          created_at: string | null
          created_by: string | null
          custo_estimado: number | null
          custo_hora: number | null
          deleted_at: string | null
          disciplina: string
          empresa_id: string
          horas_estimadas: number | null
          id: string
          margem_alvo_pct: number | null
          observacao: string | null
          projeto_id: string
          updated_at: string | null
          updated_by: string | null
          valor_venda: number | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          custo_estimado?: number | null
          custo_hora?: number | null
          deleted_at?: string | null
          disciplina: string
          empresa_id: string
          horas_estimadas?: number | null
          id?: string
          margem_alvo_pct?: number | null
          observacao?: string | null
          projeto_id: string
          updated_at?: string | null
          updated_by?: string | null
          valor_venda?: number | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          custo_estimado?: number | null
          custo_hora?: number | null
          deleted_at?: string | null
          disciplina?: string
          empresa_id?: string
          horas_estimadas?: number | null
          id?: string
          margem_alvo_pct?: number | null
          observacao?: string | null
          projeto_id?: string
          updated_at?: string | null
          updated_by?: string | null
          valor_venda?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "projeto_orcamento_fases_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_orcamento_fases_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_orcamento_fases_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      projeto_pausas: {
        Row: {
          created_at: string
          etapa_anterior_id: string | null
          id: string
          motivo: string
          pausado_em: string
          pausado_por: string | null
          projeto_id: string
          retomado_em: string | null
          retomado_por: string | null
          status_anterior: string | null
        }
        Insert: {
          created_at?: string
          etapa_anterior_id?: string | null
          id?: string
          motivo: string
          pausado_em?: string
          pausado_por?: string | null
          projeto_id: string
          retomado_em?: string | null
          retomado_por?: string | null
          status_anterior?: string | null
        }
        Update: {
          created_at?: string
          etapa_anterior_id?: string | null
          id?: string
          motivo?: string
          pausado_em?: string
          pausado_por?: string | null
          projeto_id?: string
          retomado_em?: string | null
          retomado_por?: string | null
          status_anterior?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projeto_pausas_etapa_anterior_id_fkey"
            columns: ["etapa_anterior_id"]
            isOneToOne: false
            referencedRelation: "projeto_etapas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_pausas_pausado_por_fkey"
            columns: ["pausado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_pausas_pausado_por_fkey"
            columns: ["pausado_por"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_pausas_pausado_por_fkey"
            columns: ["pausado_por"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "projeto_pausas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_pausas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_pausas_retomado_por_fkey"
            columns: ["retomado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_pausas_retomado_por_fkey"
            columns: ["retomado_por"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_pausas_retomado_por_fkey"
            columns: ["retomado_por"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
        ]
      }
      projeto_registros: {
        Row: {
          autor_nome: string | null
          dados: Json
          detalhe: string
          disciplina_id: string | null
          empresa_id: string
          financeiro: boolean
          id: string
          ocorrido_em: string
          origem_id: string | null
          projeto_id: string
          tipo: string
        }
        Insert: {
          autor_nome?: string | null
          dados?: Json
          detalhe: string
          disciplina_id?: string | null
          empresa_id: string
          financeiro?: boolean
          id?: string
          ocorrido_em?: string
          origem_id?: string | null
          projeto_id: string
          tipo: string
        }
        Update: {
          autor_nome?: string | null
          dados?: Json
          detalhe?: string
          disciplina_id?: string | null
          empresa_id?: string
          financeiro?: boolean
          id?: string
          ocorrido_em?: string
          origem_id?: string | null
          projeto_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_registros_disciplina_id_fkey"
            columns: ["disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_registros_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_registros_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_registros_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      projeto_status_historico: {
        Row: {
          de: Database["public"]["Enums"]["status_projeto"] | null
          id: string
          mudado_em: string
          mudado_por: string | null
          para: Database["public"]["Enums"]["status_projeto"]
          projeto_id: string
        }
        Insert: {
          de?: Database["public"]["Enums"]["status_projeto"] | null
          id?: string
          mudado_em?: string
          mudado_por?: string | null
          para: Database["public"]["Enums"]["status_projeto"]
          projeto_id: string
        }
        Update: {
          de?: Database["public"]["Enums"]["status_projeto"] | null
          id?: string
          mudado_em?: string
          mudado_por?: string | null
          para?: Database["public"]["Enums"]["status_projeto"]
          projeto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_status_historico_mudado_por_fkey"
            columns: ["mudado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_status_historico_mudado_por_fkey"
            columns: ["mudado_por"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_status_historico_mudado_por_fkey"
            columns: ["mudado_por"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "projeto_status_historico_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_status_historico_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      projetos: {
        Row: {
          area_m2: number | null
          cliente_id: string | null
          codigo_projeto: string | null
          comentarios: Json
          created_at: string | null
          created_by: string | null
          custo_indireto_pct: number | null
          data_final: string | null
          data_inicio: string | null
          data_previsao: string | null
          deleted_at: string | null
          disciplinas: Json | null
          empresa_id: string
          etapa_id: string | null
          exemplo: boolean
          fluxo_id: string | null
          fluxo_visto_em: string | null
          id: string
          latitude: number | null
          links: Json
          localizacao: string | null
          longitude: number | null
          nome: string
          observacao: string | null
          ordem_prioridade: number | null
          parcelas: string | null
          placa_data: string | null
          placa_status: string
          prioridade: string
          status: Database["public"]["Enums"]["status_projeto"] | null
          status_data: string | null
          updated_at: string | null
          updated_by: string | null
          valor_contrato: number | null
        }
        Insert: {
          area_m2?: number | null
          cliente_id?: string | null
          codigo_projeto?: string | null
          comentarios?: Json
          created_at?: string | null
          created_by?: string | null
          custo_indireto_pct?: number | null
          data_final?: string | null
          data_inicio?: string | null
          data_previsao?: string | null
          deleted_at?: string | null
          disciplinas?: Json | null
          empresa_id: string
          etapa_id?: string | null
          exemplo?: boolean
          fluxo_id?: string | null
          fluxo_visto_em?: string | null
          id?: string
          latitude?: number | null
          links?: Json
          localizacao?: string | null
          longitude?: number | null
          nome: string
          observacao?: string | null
          ordem_prioridade?: number | null
          parcelas?: string | null
          placa_data?: string | null
          placa_status?: string
          prioridade?: string
          status?: Database["public"]["Enums"]["status_projeto"] | null
          status_data?: string | null
          updated_at?: string | null
          updated_by?: string | null
          valor_contrato?: number | null
        }
        Update: {
          area_m2?: number | null
          cliente_id?: string | null
          codigo_projeto?: string | null
          comentarios?: Json
          created_at?: string | null
          created_by?: string | null
          custo_indireto_pct?: number | null
          data_final?: string | null
          data_inicio?: string | null
          data_previsao?: string | null
          deleted_at?: string | null
          disciplinas?: Json | null
          empresa_id?: string
          etapa_id?: string | null
          exemplo?: boolean
          fluxo_id?: string | null
          fluxo_visto_em?: string | null
          id?: string
          latitude?: number | null
          links?: Json
          localizacao?: string | null
          longitude?: number | null
          nome?: string
          observacao?: string | null
          ordem_prioridade?: number | null
          parcelas?: string | null
          placa_data?: string | null
          placa_status?: string
          prioridade?: string
          status?: Database["public"]["Enums"]["status_projeto"] | null
          status_data?: string | null
          updated_at?: string | null
          updated_by?: string | null
          valor_contrato?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "projetos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projetos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projetos_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "projeto_etapas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projetos_fluxo_id_fkey"
            columns: ["fluxo_id"]
            isOneToOne: false
            referencedRelation: "fluxos_disciplinas"
            referencedColumns: ["id"]
          },
        ]
      }
      proposta_disciplinas: {
        Row: {
          created_at: string | null
          custo_hora: number | null
          disciplina: string
          empresa_id: string
          entregaveis: string | null
          etapa: number | null
          horas_estimadas: number | null
          id: string
          parcela_pct: number | null
          posicao: number | null
          prazo_dias: number | null
          proposta_id: string
          revisoes_incluidas: number | null
          valor_venda: number | null
        }
        Insert: {
          created_at?: string | null
          custo_hora?: number | null
          disciplina: string
          empresa_id: string
          entregaveis?: string | null
          etapa?: number | null
          horas_estimadas?: number | null
          id?: string
          parcela_pct?: number | null
          posicao?: number | null
          prazo_dias?: number | null
          proposta_id: string
          revisoes_incluidas?: number | null
          valor_venda?: number | null
        }
        Update: {
          created_at?: string | null
          custo_hora?: number | null
          disciplina?: string
          empresa_id?: string
          entregaveis?: string | null
          etapa?: number | null
          horas_estimadas?: number | null
          id?: string
          parcela_pct?: number | null
          posicao?: number | null
          prazo_dias?: number | null
          proposta_id?: string
          revisoes_incluidas?: number | null
          valor_venda?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "proposta_disciplinas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_disciplinas_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "propostas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_disciplinas_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "propostas_retorno"
            referencedColumns: ["proposta_id"]
          },
        ]
      }
      proposta_projeto_lido: {
        Row: {
          ambientes: Json
          empresa_id: string
          lido_em: string
          lido_por: string | null
          proposta_id: string
        }
        Insert: {
          ambientes: Json
          empresa_id?: string
          lido_em?: string
          lido_por?: string | null
          proposta_id: string
        }
        Update: {
          ambientes?: Json
          empresa_id?: string
          lido_em?: string
          lido_por?: string | null
          proposta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposta_projeto_lido_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_projeto_lido_lido_por_fkey"
            columns: ["lido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_projeto_lido_lido_por_fkey"
            columns: ["lido_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "proposta_projeto_lido_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: true
            referencedRelation: "propostas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_projeto_lido_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: true
            referencedRelation: "propostas_retorno"
            referencedColumns: ["proposta_id"]
          },
        ]
      }
      proposta_retornos: {
        Row: {
          autor_id: string | null
          canal: string
          created_at: string
          empresa_id: string
          id: string
          proposta_id: string
          texto: string
          tipo: string
        }
        Insert: {
          autor_id?: string | null
          canal: string
          created_at?: string
          empresa_id: string
          id?: string
          proposta_id: string
          texto?: string
          tipo: string
        }
        Update: {
          autor_id?: string | null
          canal?: string
          created_at?: string
          empresa_id?: string
          id?: string
          proposta_id?: string
          texto?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposta_retornos_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_retornos_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "proposta_retornos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_retornos_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "propostas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_retornos_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "propostas_retorno"
            referencedColumns: ["proposta_id"]
          },
        ]
      }
      proposta_templates: {
        Row: {
          arquivo_path: string
          created_at: string | null
          created_by: string | null
          deleted_at: string | null
          descricao: string | null
          empresa_id: string
          id: string
          nome: string
          tipo: string
          updated_at: string | null
          variaveis: string[] | null
        }
        Insert: {
          arquivo_path: string
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          empresa_id: string
          id?: string
          nome: string
          tipo?: string
          updated_at?: string | null
          variaveis?: string[] | null
        }
        Update: {
          arquivo_path?: string
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          empresa_id?: string
          id?: string
          nome?: string
          tipo?: string
          updated_at?: string | null
          variaveis?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "proposta_templates_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      proposta_versoes: {
        Row: {
          aceita_em: string | null
          ajuste_pedido: string | null
          ajuste_pedido_em: string | null
          arquivo_path: string
          condicoes_pagamento: string
          created_at: string
          criado_por: string
          empresa_id: string
          enviado_em: string | null
          id: string
          link_snapshot: string | null
          link_token: string | null
          motivo_revisao: string
          nome_arquivo: string
          numero: number
          primeira_abertura_em: string | null
          proposta_id: string
          tamanho: number
          ultima_abertura_em: string | null
          validade: string | null
          valor_proposto: number
        }
        Insert: {
          aceita_em?: string | null
          ajuste_pedido?: string | null
          ajuste_pedido_em?: string | null
          arquivo_path: string
          condicoes_pagamento?: string
          created_at?: string
          criado_por?: string
          empresa_id: string
          enviado_em?: string | null
          id?: string
          link_snapshot?: string | null
          link_token?: string | null
          motivo_revisao?: string
          nome_arquivo: string
          numero?: number
          primeira_abertura_em?: string | null
          proposta_id: string
          tamanho: number
          ultima_abertura_em?: string | null
          validade?: string | null
          valor_proposto: number
        }
        Update: {
          aceita_em?: string | null
          ajuste_pedido?: string | null
          ajuste_pedido_em?: string | null
          arquivo_path?: string
          condicoes_pagamento?: string
          created_at?: string
          criado_por?: string
          empresa_id?: string
          enviado_em?: string | null
          id?: string
          link_snapshot?: string | null
          link_token?: string | null
          motivo_revisao?: string
          nome_arquivo?: string
          numero?: number
          primeira_abertura_em?: string | null
          proposta_id?: string
          tamanho?: number
          ultima_abertura_em?: string | null
          validade?: string | null
          valor_proposto?: number
        }
        Relationships: [
          {
            foreignKeyName: "proposta_versoes_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_versoes_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "proposta_versoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_versoes_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "propostas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_versoes_proposta_id_fkey"
            columns: ["proposta_id"]
            isOneToOne: false
            referencedRelation: "propostas_retorno"
            referencedColumns: ["proposta_id"]
          },
        ]
      }
      propostas: {
        Row: {
          area_m2: number | null
          campos_extras: Json | null
          cliente_id: string | null
          codigo: string | null
          conteudo: Json | null
          contrato_assinado: boolean
          contrato_enviado: boolean
          contrato_recusado: boolean
          created_at: string | null
          created_by: string | null
          custo_estimado: number | null
          dados_simulacao: Json | null
          deleted_at: string | null
          documento_path: string | null
          empresa_id: string
          enviada_em: string | null
          fluxo_id: string | null
          id: string
          lead_id: string | null
          localizacao: string | null
          margem_estimada_pct: number | null
          observacao: string | null
          prazo_estimado_dias: number | null
          projeto_id: string | null
          revisao_extra_hora: number | null
          revisao_extra_prancha: number | null
          status: string | null
          template_id: string | null
          tipo: string
          titulo: string
          updated_at: string | null
          updated_by: string | null
          validade: string | null
          valor_proposto: number | null
        }
        Insert: {
          area_m2?: number | null
          campos_extras?: Json | null
          cliente_id?: string | null
          codigo?: string | null
          conteudo?: Json | null
          contrato_assinado?: boolean
          contrato_enviado?: boolean
          contrato_recusado?: boolean
          created_at?: string | null
          created_by?: string | null
          custo_estimado?: number | null
          dados_simulacao?: Json | null
          deleted_at?: string | null
          documento_path?: string | null
          empresa_id: string
          enviada_em?: string | null
          fluxo_id?: string | null
          id?: string
          lead_id?: string | null
          localizacao?: string | null
          margem_estimada_pct?: number | null
          observacao?: string | null
          prazo_estimado_dias?: number | null
          projeto_id?: string | null
          revisao_extra_hora?: number | null
          revisao_extra_prancha?: number | null
          status?: string | null
          template_id?: string | null
          tipo?: string
          titulo: string
          updated_at?: string | null
          updated_by?: string | null
          validade?: string | null
          valor_proposto?: number | null
        }
        Update: {
          area_m2?: number | null
          campos_extras?: Json | null
          cliente_id?: string | null
          codigo?: string | null
          conteudo?: Json | null
          contrato_assinado?: boolean
          contrato_enviado?: boolean
          contrato_recusado?: boolean
          created_at?: string | null
          created_by?: string | null
          custo_estimado?: number | null
          dados_simulacao?: Json | null
          deleted_at?: string | null
          documento_path?: string | null
          empresa_id?: string
          enviada_em?: string | null
          fluxo_id?: string | null
          id?: string
          lead_id?: string | null
          localizacao?: string | null
          margem_estimada_pct?: number | null
          observacao?: string | null
          prazo_estimado_dias?: number | null
          projeto_id?: string | null
          revisao_extra_hora?: number | null
          revisao_extra_prancha?: number | null
          status?: string | null
          template_id?: string | null
          tipo?: string
          titulo?: string
          updated_at?: string | null
          updated_by?: string | null
          validade?: string | null
          valor_proposto?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "propostas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "propostas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "propostas_fluxo_id_fkey"
            columns: ["fluxo_id"]
            isOneToOne: false
            referencedRelation: "fluxos_disciplinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "propostas_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "propostas_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "propostas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "propostas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "propostas_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "proposta_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      prospec_bloqueios: {
        Row: {
          created_at: string
          email: string | null
          id: string
          motivo: string
          telefone_e164: string | null
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          motivo?: string
          telefone_e164?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          motivo?: string
          telefone_e164?: string | null
        }
        Relationships: []
      }
      prospec_buscas: {
        Row: {
          celula_id: string | null
          created_at: string
          encontrados: number
          erro: string | null
          id: string
          novos: number
        }
        Insert: {
          celula_id?: string | null
          created_at?: string
          encontrados?: number
          erro?: string | null
          id?: string
          novos?: number
        }
        Update: {
          celula_id?: string | null
          created_at?: string
          encontrados?: number
          erro?: string | null
          id?: string
          novos?: number
        }
        Relationships: [
          {
            foreignKeyName: "prospec_buscas_celula_id_fkey"
            columns: ["celula_id"]
            isOneToOne: false
            referencedRelation: "prospec_celulas"
            referencedColumns: ["id"]
          },
        ]
      }
      prospec_celulas: {
        Row: {
          cidade: string
          id: string
          leads_novos: number
          prioridade: number
          regiao: string
          segmento: string
          uf: string
          ultima_busca_em: string | null
        }
        Insert: {
          cidade: string
          id?: string
          leads_novos?: number
          prioridade: number
          regiao: string
          segmento: string
          uf: string
          ultima_busca_em?: string | null
        }
        Update: {
          cidade?: string
          id?: string
          leads_novos?: number
          prioridade?: number
          regiao?: string
          segmento?: string
          uf?: string
          ultima_busca_em?: string | null
        }
        Relationships: []
      }
      prospec_config: {
        Row: {
          ativo: boolean
          id: boolean
          repetir_apos_dias: number
          teto_semanal_buscas: number
        }
        Insert: {
          ativo?: boolean
          id?: boolean
          repetir_apos_dias?: number
          teto_semanal_buscas?: number
        }
        Update: {
          ativo?: boolean
          id?: boolean
          repetir_apos_dias?: number
          teto_semanal_buscas?: number
        }
        Relationships: []
      }
      prospec_envios: {
        Row: {
          canal: string | null
          created_at: string
          criado_por: string | null
          id: string
          lead_id: string
          modelo: string | null
          resultado: string
          texto: string | null
        }
        Insert: {
          canal?: string | null
          created_at?: string
          criado_por?: string | null
          id?: string
          lead_id: string
          modelo?: string | null
          resultado: string
          texto?: string | null
        }
        Update: {
          canal?: string | null
          created_at?: string
          criado_por?: string | null
          id?: string
          lead_id?: string
          modelo?: string | null
          resultado?: string
          texto?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prospec_envios_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "prospec_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      prospec_leads: {
        Row: {
          canal: string
          cidade: string | null
          cnae_principal: string | null
          cnpj: string | null
          confianca_contato: string
          contato_nome: string | null
          created_at: string
          criado_por: string | null
          email: string | null
          endereco: string | null
          enriquecido_em: string | null
          fila_em: string | null
          id: string
          nome: string
          nota_encaixe: number
          origem: string
          place_id: string | null
          pulado_em: string | null
          qualidade: string | null
          razao_social: string | null
          regiao: string | null
          segmento: string
          segmento_teste: boolean
          site: string | null
          status: string
          telefone: string | null
          telefone_adicional: string | null
          telefone_e164: string | null
          tipo_telefone: string
          uf: string | null
          ultimo_contato_em: string | null
          whatsapp_na_fonte: boolean
        }
        Insert: {
          canal?: string
          cidade?: string | null
          cnae_principal?: string | null
          cnpj?: string | null
          confianca_contato?: string
          contato_nome?: string | null
          created_at?: string
          criado_por?: string | null
          email?: string | null
          endereco?: string | null
          enriquecido_em?: string | null
          fila_em?: string | null
          id?: string
          nome: string
          nota_encaixe?: number
          origem?: string
          place_id?: string | null
          pulado_em?: string | null
          qualidade?: string | null
          razao_social?: string | null
          regiao?: string | null
          segmento: string
          segmento_teste?: boolean
          site?: string | null
          status?: string
          telefone?: string | null
          telefone_adicional?: string | null
          telefone_e164?: string | null
          tipo_telefone?: string
          uf?: string | null
          ultimo_contato_em?: string | null
          whatsapp_na_fonte?: boolean
        }
        Update: {
          canal?: string
          cidade?: string | null
          cnae_principal?: string | null
          cnpj?: string | null
          confianca_contato?: string
          contato_nome?: string | null
          created_at?: string
          criado_por?: string | null
          email?: string | null
          endereco?: string | null
          enriquecido_em?: string | null
          fila_em?: string | null
          id?: string
          nome?: string
          nota_encaixe?: number
          origem?: string
          place_id?: string | null
          pulado_em?: string | null
          qualidade?: string | null
          razao_social?: string | null
          regiao?: string | null
          segmento?: string
          segmento_teste?: boolean
          site?: string | null
          status?: string
          telefone?: string | null
          telefone_adicional?: string | null
          telefone_e164?: string | null
          tipo_telefone?: string
          uf?: string | null
          ultimo_contato_em?: string | null
          whatsapp_na_fonte?: boolean
        }
        Relationships: []
      }
      push_inscricoes: {
        Row: {
          aparelho: string | null
          auth: string
          created_at: string
          empresa_id: string
          endpoint: string
          id: string
          p256dh: string
          ultimo_envio: string | null
          user_id: string
        }
        Insert: {
          aparelho?: string | null
          auth: string
          created_at?: string
          empresa_id: string
          endpoint: string
          id?: string
          p256dh: string
          ultimo_envio?: string | null
          user_id: string
        }
        Update: {
          aparelho?: string | null
          auth?: string
          created_at?: string
          empresa_id?: string
          endpoint?: string
          id?: string
          p256dh?: string
          ultimo_envio?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_inscricoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_inscricoes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_inscricoes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      rate_limit_attempts: {
        Row: {
          created_at: string
          id: number
          key: string
        }
        Insert: {
          created_at?: string
          id?: number
          key: string
        }
        Update: {
          created_at?: string
          id?: number
          key?: string
        }
        Relationships: []
      }
      receitas: {
        Row: {
          baixa_de_id: string | null
          categoria_id: string | null
          centro_custo_id: string | null
          cliente_id: string | null
          conta_id: string | null
          created_at: string | null
          created_by: string | null
          data_competencia: string | null
          data_recebimento: string | null
          data_vencimento: string | null
          deleted_at: string | null
          desconto: number
          descricao: string
          empresa_id: string
          forma_pagamento: string | null
          grupo_parcela: string | null
          id: string
          import_batch_id: string | null
          import_line_hash: string | null
          juros: number
          maquininha_id: string | null
          maquininha_parcelas: number | null
          maquininha_taxa_pct: number | null
          multa: number
          nota_fiscal: string | null
          obra_lancamento_origem_id: string | null
          observacao: string | null
          parcela_numero: number | null
          parcela_total: number | null
          periodicidade: string | null
          projeto_id: string | null
          receita_pai_id: string | null
          recorrente: boolean
          status: Database["public"]["Enums"]["status_financeiro"] | null
          tags: string[] | null
          taxa_maquininha: number | null
          updated_at: string | null
          updated_by: string | null
          valor: number
          valor_original: number | null
        }
        Insert: {
          baixa_de_id?: string | null
          categoria_id?: string | null
          centro_custo_id?: string | null
          cliente_id?: string | null
          conta_id?: string | null
          created_at?: string | null
          created_by?: string | null
          data_competencia?: string | null
          data_recebimento?: string | null
          data_vencimento?: string | null
          deleted_at?: string | null
          desconto?: number
          descricao: string
          empresa_id: string
          forma_pagamento?: string | null
          grupo_parcela?: string | null
          id?: string
          import_batch_id?: string | null
          import_line_hash?: string | null
          juros?: number
          maquininha_id?: string | null
          maquininha_parcelas?: number | null
          maquininha_taxa_pct?: number | null
          multa?: number
          nota_fiscal?: string | null
          obra_lancamento_origem_id?: string | null
          observacao?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          periodicidade?: string | null
          projeto_id?: string | null
          receita_pai_id?: string | null
          recorrente?: boolean
          status?: Database["public"]["Enums"]["status_financeiro"] | null
          tags?: string[] | null
          taxa_maquininha?: number | null
          updated_at?: string | null
          updated_by?: string | null
          valor: number
          valor_original?: number | null
        }
        Update: {
          baixa_de_id?: string | null
          categoria_id?: string | null
          centro_custo_id?: string | null
          cliente_id?: string | null
          conta_id?: string | null
          created_at?: string | null
          created_by?: string | null
          data_competencia?: string | null
          data_recebimento?: string | null
          data_vencimento?: string | null
          deleted_at?: string | null
          desconto?: number
          descricao?: string
          empresa_id?: string
          forma_pagamento?: string | null
          grupo_parcela?: string | null
          id?: string
          import_batch_id?: string | null
          import_line_hash?: string | null
          juros?: number
          maquininha_id?: string | null
          maquininha_parcelas?: number | null
          maquininha_taxa_pct?: number | null
          multa?: number
          nota_fiscal?: string | null
          obra_lancamento_origem_id?: string | null
          observacao?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          periodicidade?: string | null
          projeto_id?: string | null
          receita_pai_id?: string | null
          recorrente?: boolean
          status?: Database["public"]["Enums"]["status_financeiro"] | null
          tags?: string[] | null
          taxa_maquininha?: number | null
          updated_at?: string | null
          updated_by?: string | null
          valor?: number
          valor_original?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "receitas_baixa_de_id_fkey"
            columns: ["baixa_de_id"]
            isOneToOne: false
            referencedRelation: "receitas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receitas_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receitas_centro_custo_id_fkey"
            columns: ["centro_custo_id"]
            isOneToOne: false
            referencedRelation: "centros_custo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receitas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receitas_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receitas_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "view_financas_resumo"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "receitas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receitas_maquininha_id_fkey"
            columns: ["maquininha_id"]
            isOneToOne: false
            referencedRelation: "maquininhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receitas_obra_lancamento_origem_id_fkey"
            columns: ["obra_lancamento_origem_id"]
            isOneToOne: false
            referencedRelation: "obra_conta_lancamento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receitas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receitas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receitas_receita_pai_id_fkey"
            columns: ["receita_pai_id"]
            isOneToOne: false
            referencedRelation: "receitas"
            referencedColumns: ["id"]
          },
        ]
      }
      recursos_previa: {
        Row: {
          ativo: boolean
          chave: string
          created_at: string
          descricao: string
          nome: string
        }
        Insert: {
          ativo?: boolean
          chave: string
          created_at?: string
          descricao: string
          nome: string
        }
        Update: {
          ativo?: boolean
          chave?: string
          created_at?: string
          descricao?: string
          nome?: string
        }
        Relationships: []
      }
      registros_acesso: {
        Row: {
          conta_id: string | null
          created_at: string
          empresa_id: string | null
          id: string
          ip: string | null
          origem: string
          sessao_id: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          conta_id?: string | null
          created_at?: string
          empresa_id?: string | null
          id?: string
          ip?: string | null
          origem: string
          sessao_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          conta_id?: string | null
          created_at?: string
          empresa_id?: string | null
          id?: string
          ip?: string | null
          origem?: string
          sessao_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registros_acesso_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      resumos_semanais: {
        Row: {
          conteudo: Json
          created_at: string
          empresa_id: string
          escopo: string
          fatos: Json
          id: string
          modelo: string | null
          semana_inicio: string
          tokens_entrada: number
          tokens_saida: number
          updated_at: string
          user_id: string | null
        }
        Insert: {
          conteudo: Json
          created_at?: string
          empresa_id: string
          escopo: string
          fatos: Json
          id?: string
          modelo?: string | null
          semana_inicio: string
          tokens_entrada?: number
          tokens_saida?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          conteudo?: Json
          created_at?: string
          empresa_id?: string
          escopo?: string
          fatos?: Json
          id?: string
          modelo?: string | null
          semana_inicio?: string
          tokens_entrada?: number
          tokens_saida?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resumos_semanais_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resumos_semanais_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resumos_semanais_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      reuniao: {
        Row: {
          created_at: string
          criado_por: string | null
          granola_note_id: string | null
          id: string
          ocorreu_em: string
          origem_contato: string | null
          origem_nome: string | null
          proximo_passo: string | null
          proximo_passo_em: string | null
          redacoes: Json
          status: string
          tipo: string
          tipo_confianca: number | null
          tipo_corrigido: string | null
          titulo: string
          transcript_redigido: string | null
        }
        Insert: {
          created_at?: string
          criado_por?: string | null
          granola_note_id?: string | null
          id?: string
          ocorreu_em: string
          origem_contato?: string | null
          origem_nome?: string | null
          proximo_passo?: string | null
          proximo_passo_em?: string | null
          redacoes?: Json
          status?: string
          tipo?: string
          tipo_confianca?: number | null
          tipo_corrigido?: string | null
          titulo: string
          transcript_redigido?: string | null
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          granola_note_id?: string | null
          id?: string
          ocorreu_em?: string
          origem_contato?: string | null
          origem_nome?: string | null
          proximo_passo?: string | null
          proximo_passo_em?: string | null
          redacoes?: Json
          status?: string
          tipo?: string
          tipo_confianca?: number | null
          tipo_corrigido?: string | null
          titulo?: string
          transcript_redigido?: string | null
        }
        Relationships: []
      }
      reuniao_insight: {
        Row: {
          categoria: string
          citacao: string
          created_at: string
          falante: string
          id: string
          modulo_pilar: string | null
          removido: boolean
          reuniao_id: string
          texto: string
          texto_duvidoso: boolean
        }
        Insert: {
          categoria: string
          citacao: string
          created_at?: string
          falante?: string
          id?: string
          modulo_pilar?: string | null
          removido?: boolean
          reuniao_id: string
          texto: string
          texto_duvidoso?: boolean
        }
        Update: {
          categoria?: string
          citacao?: string
          created_at?: string
          falante?: string
          id?: string
          modulo_pilar?: string | null
          removido?: boolean
          reuniao_id?: string
          texto?: string
          texto_duvidoso?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "reuniao_insight_reuniao_id_fkey"
            columns: ["reuniao_id"]
            isOneToOne: false
            referencedRelation: "reuniao"
            referencedColumns: ["id"]
          },
        ]
      }
      reuniao_segmento: {
        Row: {
          fim: number
          id: string
          inicio: number
          proporcao_ruido: number | null
          reuniao_id: string
          tipo: string
        }
        Insert: {
          fim: number
          id?: string
          inicio: number
          proporcao_ruido?: number | null
          reuniao_id: string
          tipo: string
        }
        Update: {
          fim?: number
          id?: string
          inicio?: number
          proporcao_ruido?: number | null
          reuniao_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "reuniao_segmento_reuniao_id_fkey"
            columns: ["reuniao_id"]
            isOneToOne: false
            referencedRelation: "reuniao"
            referencedColumns: ["id"]
          },
        ]
      }
      sinapi_composicoes: {
        Row: {
          busca: string | null
          codigo: number
          created_at: string
          custos: Json
          descricao: string
          fonte: string
          grupo: string
          importado_por: string | null
          mes_base: string
          regime: string
          unidade: string
        }
        Insert: {
          busca?: string | null
          codigo: number
          created_at?: string
          custos: Json
          descricao: string
          fonte: string
          grupo: string
          importado_por?: string | null
          mes_base: string
          regime: string
          unidade: string
        }
        Update: {
          busca?: string | null
          codigo?: number
          created_at?: string
          custos?: Json
          descricao?: string
          fonte?: string
          grupo?: string
          importado_por?: string | null
          mes_base?: string
          regime?: string
          unidade?: string
        }
        Relationships: []
      }
      sinapi_precos_insumo: {
        Row: {
          codigo: number
          created_at: string
          descricao: string
          fonte: string
          importado_por: string | null
          mes_base: string
          origem: string
          regime: string
          uf: string
          unidade: string
          valor: number
        }
        Insert: {
          codigo: number
          created_at?: string
          descricao: string
          fonte: string
          importado_por?: string | null
          mes_base: string
          origem: string
          regime: string
          uf: string
          unidade: string
          valor: number
        }
        Update: {
          codigo?: number
          created_at?: string
          descricao?: string
          fonte?: string
          importado_por?: string | null
          mes_base?: string
          origem?: string
          regime?: string
          uf?: string
          unidade?: string
          valor?: number
        }
        Relationships: []
      }
      status_components: {
        Row: {
          id: string
          nome_exibicao: string
          ordem: number
          slug: string
        }
        Insert: {
          id?: string
          nome_exibicao: string
          ordem?: number
          slug: string
        }
        Update: {
          id?: string
          nome_exibicao?: string
          ordem?: number
          slug?: string
        }
        Relationships: []
      }
      status_incident_components: {
        Row: {
          component_id: string
          incident_id: string
        }
        Insert: {
          component_id: string
          incident_id: string
        }
        Update: {
          component_id?: string
          incident_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "status_incident_components_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "status_components"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "status_incident_components_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "status_current"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "status_incident_components_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "status_incidents"
            referencedColumns: ["id"]
          },
        ]
      }
      status_incident_updates: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          incident_id: string
          mensagem: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          incident_id: string
          mensagem: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          incident_id?: string
          mensagem?: string
        }
        Relationships: [
          {
            foreignKeyName: "status_incident_updates_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "status_incidents"
            referencedColumns: ["id"]
          },
        ]
      }
      status_incidents: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          resolved_at: string | null
          severidade: string
          status: string
          titulo: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          resolved_at?: string | null
          severidade: string
          status?: string
          titulo: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          resolved_at?: string | null
          severidade?: string
          status?: string
          titulo?: string
        }
        Relationships: []
      }
      status_manutencoes: {
        Row: {
          cancelada_em: string | null
          created_at: string
          created_by: string | null
          fim: string
          id: string
          inicio: string
          mensagem: string | null
          titulo: string
        }
        Insert: {
          cancelada_em?: string | null
          created_at?: string
          created_by?: string | null
          fim: string
          id?: string
          inicio: string
          mensagem?: string | null
          titulo: string
        }
        Update: {
          cancelada_em?: string | null
          created_at?: string
          created_by?: string | null
          fim?: string
          id?: string
          inicio?: string
          mensagem?: string | null
          titulo?: string
        }
        Relationships: []
      }
      tarefa_contadores: {
        Row: {
          empresa_id: string
          ultimo: number
        }
        Insert: {
          empresa_id: string
          ultimo?: number
        }
        Update: {
          empresa_id?: string
          ultimo?: number
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_contadores_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_etapas: {
        Row: {
          bucket: string | null
          cor: string | null
          created_at: string
          empresa_id: string
          id: string
          nome: string
          ordem: number
        }
        Insert: {
          bucket?: string | null
          cor?: string | null
          created_at?: string
          empresa_id: string
          id?: string
          nome: string
          ordem?: number
        }
        Update: {
          bucket?: string | null
          cor?: string | null
          created_at?: string
          empresa_id?: string
          id?: string
          nome?: string
          ordem?: number
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_etapas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_responsaveis: {
        Row: {
          created_at: string
          empresa_id: string
          pessoa_id: string
          tarefa_id: string
        }
        Insert: {
          created_at?: string
          empresa_id: string
          pessoa_id: string
          tarefa_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          pessoa_id?: string
          tarefa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_responsaveis_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefa_responsaveis_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefa_responsaveis_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefa_responsaveis_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "tarefa_responsaveis_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "tarefas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefas: {
        Row: {
          comentarios: Json
          created_at: string
          created_by: string | null
          data_inicio: string | null
          descricao: string | null
          empresa_id: string
          etapa_id: string | null
          hora_fim: string | null
          hora_inicio: string | null
          horas_estimadas: number | null
          horas_reais: number | null
          id: string
          labels: string[]
          links: Json
          numero: number
          obra_frente_id: string | null
          obra_id: string | null
          portal_entrega_id: string | null
          prazo: string | null
          prioridade: string
          projeto_disciplina_id: string | null
          projeto_id: string | null
          responsavel_id: string | null
          retrabalho: boolean
          sensivel_clima: string | null
          sinalizada: boolean
          status: string
          titulo: string
          updated_at: string
        }
        Insert: {
          comentarios?: Json
          created_at?: string
          created_by?: string | null
          data_inicio?: string | null
          descricao?: string | null
          empresa_id: string
          etapa_id?: string | null
          hora_fim?: string | null
          hora_inicio?: string | null
          horas_estimadas?: number | null
          horas_reais?: number | null
          id?: string
          labels?: string[]
          links?: Json
          numero?: number
          obra_frente_id?: string | null
          obra_id?: string | null
          portal_entrega_id?: string | null
          prazo?: string | null
          prioridade?: string
          projeto_disciplina_id?: string | null
          projeto_id?: string | null
          responsavel_id?: string | null
          retrabalho?: boolean
          sensivel_clima?: string | null
          sinalizada?: boolean
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          comentarios?: Json
          created_at?: string
          created_by?: string | null
          data_inicio?: string | null
          descricao?: string | null
          empresa_id?: string
          etapa_id?: string | null
          hora_fim?: string | null
          hora_inicio?: string | null
          horas_estimadas?: number | null
          horas_reais?: number | null
          id?: string
          labels?: string[]
          links?: Json
          numero?: number
          obra_frente_id?: string | null
          obra_id?: string | null
          portal_entrega_id?: string | null
          prazo?: string | null
          prioridade?: string
          projeto_disciplina_id?: string | null
          projeto_id?: string | null
          responsavel_id?: string | null
          retrabalho?: boolean
          sensivel_clima?: string | null
          sinalizada?: boolean
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "tarefa_etapas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_obra_frente_id_fkey"
            columns: ["obra_frente_id"]
            isOneToOne: false
            referencedRelation: "obra_frente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_obra_id_fkey"
            columns: ["obra_id"]
            isOneToOne: false
            referencedRelation: "obras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_portal_entrega_id_fkey"
            columns: ["portal_entrega_id"]
            isOneToOne: false
            referencedRelation: "portal_entregas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_projeto_disciplina_id_fkey"
            columns: ["projeto_disciplina_id"]
            isOneToOne: false
            referencedRelation: "projeto_disciplinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "pessoas_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "view_folha_pagamento"
            referencedColumns: ["pessoa_id"]
          },
        ]
      }
      templates_projeto: {
        Row: {
          ativo: boolean | null
          checklist: Json | null
          created_at: string | null
          created_by: string | null
          deleted_at: string | null
          descricao: string | null
          empresa_id: string
          fases: Json
          id: string
          nome: string
          tipo_servico: string
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          ativo?: boolean | null
          checklist?: Json | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          empresa_id: string
          fases?: Json
          id?: string
          nome: string
          tipo_servico: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          ativo?: boolean | null
          checklist?: Json | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          descricao?: string | null
          empresa_id?: string
          fases?: Json
          id?: string
          nome?: string
          tipo_servico?: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "templates_projeto_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      terms_acceptances: {
        Row: {
          accepted_at: string
          empresa_id: string | null
          id: string
          privacy_version: string
          source: string
          terms_version: string
          user_id: string
        }
        Insert: {
          accepted_at?: string
          empresa_id?: string | null
          id?: string
          privacy_version: string
          source: string
          terms_version: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          empresa_id?: string | null
          id?: string
          privacy_version?: string
          source?: string
          terms_version?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "terms_acceptances_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      timesheet_lancamentos: {
        Row: {
          aprovado_por: string | null
          created_at: string | null
          data: string
          descricao: string
          empresa_id: string
          fase_id: string | null
          horas: number
          id: string
          projeto_id: string
          status: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          aprovado_por?: string | null
          created_at?: string | null
          data?: string
          descricao: string
          empresa_id: string
          fase_id?: string | null
          horas: number
          id?: string
          projeto_id: string
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          aprovado_por?: string | null
          created_at?: string | null
          data?: string
          descricao?: string
          empresa_id?: string
          fase_id?: string | null
          horas?: number
          id?: string
          projeto_id?: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timesheet_lancamentos_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_lancamentos_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "timesheet_lancamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_lancamentos_fase_id_fkey"
            columns: ["fase_id"]
            isOneToOne: false
            referencedRelation: "projeto_orcamento_fases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_lancamentos_fase_id_fkey"
            columns: ["fase_id"]
            isOneToOne: false
            referencedRelation: "v_budget_vs_actual"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_lancamentos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_lancamentos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_lancamentos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_lancamentos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      transferencias: {
        Row: {
          conta_destino_id: string
          conta_origem_id: string
          created_at: string
          created_by: string | null
          data_transferencia: string
          deleted_at: string | null
          descricao: string | null
          empresa_id: string
          id: string
          observacao: string | null
          status: string
          updated_at: string
          updated_by: string | null
          valor: number
        }
        Insert: {
          conta_destino_id: string
          conta_origem_id: string
          created_at?: string
          created_by?: string | null
          data_transferencia: string
          deleted_at?: string | null
          descricao?: string | null
          empresa_id: string
          id?: string
          observacao?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          valor: number
        }
        Update: {
          conta_destino_id?: string
          conta_origem_id?: string
          created_at?: string
          created_by?: string | null
          data_transferencia?: string
          deleted_at?: string | null
          descricao?: string | null
          empresa_id?: string
          id?: string
          observacao?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "transferencias_conta_destino_id_fkey"
            columns: ["conta_destino_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transferencias_conta_destino_id_fkey"
            columns: ["conta_destino_id"]
            isOneToOne: false
            referencedRelation: "view_financas_resumo"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "transferencias_conta_origem_id_fkey"
            columns: ["conta_origem_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transferencias_conta_origem_id_fkey"
            columns: ["conta_origem_id"]
            isOneToOne: false
            referencedRelation: "view_financas_resumo"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "transferencias_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_niveis: {
        Row: {
          import_habilitado: boolean
          max_obras: number | null
          max_projetos: number | null
          max_usuarios: number | null
          nivel: string
          portal_habilitado: boolean
          tokens_total: number | null
          updated_at: string
        }
        Insert: {
          import_habilitado?: boolean
          max_obras?: number | null
          max_projetos?: number | null
          max_usuarios?: number | null
          nivel: string
          portal_habilitado?: boolean
          tokens_total?: number | null
          updated_at?: string
        }
        Update: {
          import_habilitado?: boolean
          max_obras?: number | null
          max_projetos?: number | null
          max_usuarios?: number | null
          nivel?: string
          portal_habilitado?: boolean
          tokens_total?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      ultra_admin_modes: {
        Row: {
          scoped: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          scoped?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          scoped?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      usuario_dispositivos: {
        Row: {
          descricao: string | null
          dispositivo_id: string
          primeiro_em: string
          ultimo_em: string
          user_id: string
        }
        Insert: {
          descricao?: string | null
          dispositivo_id: string
          primeiro_em?: string
          ultimo_em?: string
          user_id: string
        }
        Update: {
          descricao?: string | null
          dispositivo_id?: string
          primeiro_em?: string
          ultimo_em?: string
          user_id?: string
        }
        Relationships: []
      }
      usuario_previas: {
        Row: {
          chave: string
          ligado_em: string
          user_id: string
        }
        Insert: {
          chave: string
          ligado_em?: string
          user_id: string
        }
        Update: {
          chave?: string
          ligado_em?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usuario_previas_chave_fkey"
            columns: ["chave"]
            isOneToOne: false
            referencedRelation: "recursos_previa"
            referencedColumns: ["chave"]
          },
        ]
      }
    }
    Views: {
      escopos_safe: {
        Row: {
          adiado_ate: string | null
          aprovado_em: string | null
          aprovado_por: string | null
          created_at: string | null
          created_by: string | null
          custo_estimado: number | null
          deleted_at: string | null
          descricao: string | null
          descricao_cliente: string | null
          empresa_id: string | null
          enviado_cliente_em: string | null
          escopo_itens: Json | null
          horas_estimadas: number | null
          id: string | null
          impacto_prazo_dias: number | null
          justificativa: string | null
          motivo_cliente: string | null
          pode_ver_valor: boolean | null
          projeto_id: string | null
          projeto_nome: string | null
          responder_ate: string | null
          resposta_cliente: string | null
          resposta_cliente_comentario: string | null
          resposta_cliente_em: string | null
          resposta_cliente_nome: string | null
          status: string | null
          tipo: string | null
          updated_at: string | null
          updated_by: string | null
          valor_aditivo: number | null
        }
        Relationships: [
          {
            foreignKeyName: "escopos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escopos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escopos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      lancamentos: {
        Row: {
          baixa_de_id: string | null
          cartao_id: string | null
          categoria_id: string | null
          categoria_nome: string | null
          centro_custo_id: string | null
          conta_id: string | null
          conta_nome: string | null
          contraparte_id: string | null
          contraparte_nome: string | null
          contraparte_tipo: string | null
          created_at: string | null
          created_by: string | null
          data_competencia: string | null
          data_efetivacao: string | null
          data_vencimento: string | null
          deleted_at: string | null
          desconto: number | null
          descricao: string | null
          empresa_id: string | null
          fatura_id: string | null
          forma_pagamento: string | null
          grupo_parcela: string | null
          grupo_status: string | null
          grupo_tipo: string | null
          grupo_total_original: number | null
          id: string | null
          is_fatura_payment: boolean | null
          juros: number | null
          maquininha_id: string | null
          maquininha_nome: string | null
          maquininha_parcelas: number | null
          maquininha_taxa_pct: number | null
          multa: number | null
          nota_fiscal: string | null
          observacao: string | null
          parcela_numero: number | null
          parcela_total: number | null
          periodicidade: string | null
          projeto_codigo: string | null
          projeto_id: string | null
          projeto_nome: string | null
          recorrente: boolean | null
          status: string | null
          tags: string[] | null
          taxa_de_receita_id: string | null
          taxa_maquininha: number | null
          tipo: string | null
          transferencia_par_id: string | null
          updated_at: string | null
          updated_by: string | null
          valor: number | null
          valor_original: number | null
        }
        Relationships: []
      }
      leads_safe: {
        Row: {
          cliente_id: string | null
          cnpj: string | null
          contato: string | null
          convertido_em: string | null
          created_at: string | null
          created_by: string | null
          deleted_at: string | null
          email: string | null
          empresa_id: string | null
          empresa_lead: string | null
          etapa_id: string | null
          id: string | null
          motivo_perda: string | null
          nome: string | null
          notas: string | null
          origem: string | null
          pode_ver_valor: boolean | null
          previsao_fechamento: string | null
          proximo_passo: string | null
          proximo_passo_em: string | null
          responsavel_id: string | null
          sobrenome: string | null
          status: string | null
          sugestao_dispensada_em: string | null
          updated_at: string | null
          valor_estimado: number | null
        }
        Insert: {
          cliente_id?: string | null
          cnpj?: string | null
          contato?: string | null
          convertido_em?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          email?: string | null
          empresa_id?: string | null
          empresa_lead?: string | null
          etapa_id?: string | null
          id?: string | null
          motivo_perda?: string | null
          nome?: string | null
          notas?: string | null
          origem?: string | null
          pode_ver_valor?: never
          previsao_fechamento?: string | null
          proximo_passo?: string | null
          proximo_passo_em?: string | null
          responsavel_id?: string | null
          sobrenome?: string | null
          status?: string | null
          sugestao_dispensada_em?: string | null
          updated_at?: string | null
          valor_estimado?: never
        }
        Update: {
          cliente_id?: string | null
          cnpj?: string | null
          contato?: string | null
          convertido_em?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          email?: string | null
          empresa_id?: string | null
          empresa_lead?: string | null
          etapa_id?: string | null
          id?: string | null
          motivo_perda?: string | null
          nome?: string | null
          notas?: string | null
          origem?: string | null
          pode_ver_valor?: never
          previsao_fechamento?: string | null
          proximo_passo?: string | null
          proximo_passo_em?: string | null
          responsavel_id?: string | null
          sobrenome?: string | null
          status?: string | null
          sugestao_dispensada_em?: string | null
          updated_at?: string | null
          valor_estimado?: never
        }
        Relationships: [
          {
            foreignKeyName: "leads_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "lead_etapas"
            referencedColumns: ["id"]
          },
        ]
      }
      pessoas_safe: {
        Row: {
          cargo: string | null
          chaves_pix: Json | null
          cnpj: string | null
          contas_bancarias: Json | null
          cpf: string | null
          created_at: string | null
          data_admissao: string | null
          data_demissao: string | null
          data_nascimento: string | null
          deleted_at: string | null
          email: string | null
          empresa_id: string | null
          endereco: string | null
          horas_semanais: number | null
          id: string | null
          nome: string | null
          percentual_producao: number | null
          pis_nit: string | null
          pode_ver_sensivel: boolean | null
          primeiro_nome: string | null
          profile_id: string | null
          razao_social: string | null
          rg: string | null
          salario_fixo: number | null
          sobrenome: string | null
          status: string | null
          telefone: string | null
          tipo_contrato: string | null
          updated_at: string | null
          valor_m2: number | null
        }
        Insert: {
          cargo?: string | null
          chaves_pix?: never
          cnpj?: string | null
          contas_bancarias?: never
          cpf?: never
          created_at?: string | null
          data_admissao?: string | null
          data_demissao?: string | null
          data_nascimento?: string | null
          deleted_at?: string | null
          email?: string | null
          empresa_id?: string | null
          endereco?: string | null
          horas_semanais?: number | null
          id?: string | null
          nome?: string | null
          percentual_producao?: never
          pis_nit?: string | null
          pode_ver_sensivel?: never
          primeiro_nome?: string | null
          profile_id?: string | null
          razao_social?: string | null
          rg?: string | null
          salario_fixo?: never
          sobrenome?: string | null
          status?: string | null
          telefone?: string | null
          tipo_contrato?: string | null
          updated_at?: string | null
          valor_m2?: never
        }
        Update: {
          cargo?: string | null
          chaves_pix?: never
          cnpj?: string | null
          contas_bancarias?: never
          cpf?: never
          created_at?: string | null
          data_admissao?: string | null
          data_demissao?: string | null
          data_nascimento?: string | null
          deleted_at?: string | null
          email?: string | null
          empresa_id?: string | null
          endereco?: string | null
          horas_semanais?: number | null
          id?: string | null
          nome?: string | null
          percentual_producao?: never
          pis_nit?: string | null
          pode_ver_sensivel?: never
          primeiro_nome?: string | null
          profile_id?: string | null
          razao_social?: string | null
          rg?: string | null
          salario_fixo?: never
          sobrenome?: string | null
          status?: string | null
          telefone?: string | null
          tipo_contrato?: string | null
          updated_at?: string | null
          valor_m2?: never
        }
        Relationships: [
          {
            foreignKeyName: "pessoas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "v_uso_tokens_usuario_ciclo"
            referencedColumns: ["user_id"]
          },
        ]
      }
      projetos_safe: {
        Row: {
          area_m2: number | null
          cliente_id: string | null
          codigo_projeto: string | null
          comentarios: Json | null
          created_at: string | null
          created_by: string | null
          custo_indireto_pct: number | null
          data_final: string | null
          data_inicio: string | null
          data_previsao: string | null
          deleted_at: string | null
          disciplinas: Json | null
          empresa_id: string | null
          etapa_id: string | null
          id: string | null
          latitude: number | null
          links: Json | null
          localizacao: string | null
          longitude: number | null
          nome: string | null
          observacao: string | null
          ordem_prioridade: number | null
          parcelas: string | null
          placa_data: string | null
          placa_status: string | null
          pode_ver_valor: boolean | null
          prioridade: string | null
          status: Database["public"]["Enums"]["status_projeto"] | null
          status_data: string | null
          updated_at: string | null
          updated_by: string | null
          valor_contrato: number | null
        }
        Insert: {
          area_m2?: number | null
          cliente_id?: string | null
          codigo_projeto?: string | null
          comentarios?: Json | null
          created_at?: string | null
          created_by?: string | null
          custo_indireto_pct?: never
          data_final?: string | null
          data_inicio?: string | null
          data_previsao?: string | null
          deleted_at?: string | null
          disciplinas?: Json | null
          empresa_id?: string | null
          etapa_id?: string | null
          id?: string | null
          latitude?: number | null
          links?: Json | null
          localizacao?: string | null
          longitude?: number | null
          nome?: string | null
          observacao?: string | null
          ordem_prioridade?: number | null
          parcelas?: string | null
          placa_data?: string | null
          placa_status?: string | null
          pode_ver_valor?: never
          prioridade?: string | null
          status?: Database["public"]["Enums"]["status_projeto"] | null
          status_data?: string | null
          updated_at?: string | null
          updated_by?: string | null
          valor_contrato?: never
        }
        Update: {
          area_m2?: number | null
          cliente_id?: string | null
          codigo_projeto?: string | null
          comentarios?: Json | null
          created_at?: string | null
          created_by?: string | null
          custo_indireto_pct?: never
          data_final?: string | null
          data_inicio?: string | null
          data_previsao?: string | null
          deleted_at?: string | null
          disciplinas?: Json | null
          empresa_id?: string | null
          etapa_id?: string | null
          id?: string | null
          latitude?: number | null
          links?: Json | null
          localizacao?: string | null
          longitude?: number | null
          nome?: string | null
          observacao?: string | null
          ordem_prioridade?: number | null
          parcelas?: string | null
          placa_data?: string | null
          placa_status?: string | null
          pode_ver_valor?: never
          prioridade?: string | null
          status?: Database["public"]["Enums"]["status_projeto"] | null
          status_data?: string | null
          updated_at?: string | null
          updated_by?: string | null
          valor_contrato?: never
        }
        Relationships: [
          {
            foreignKeyName: "projetos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projetos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projetos_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "projeto_etapas"
            referencedColumns: ["id"]
          },
        ]
      }
      propostas_retorno: {
        Row: {
          contatos: number | null
          empresa_id: string | null
          enviada_em: string | null
          proposta_id: string | null
          respondida_em: string | null
          retorno_em: string | null
          ultimo_contato_em: string | null
        }
        Relationships: [
          {
            foreignKeyName: "propostas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      status_current: {
        Row: {
          id: string | null
          nome_exibicao: string | null
          ordem: number | null
          slug: string | null
          status_efetivo: string | null
        }
        Insert: {
          id?: string | null
          nome_exibicao?: string | null
          ordem?: number | null
          slug?: string | null
          status_efetivo?: never
        }
        Update: {
          id?: string | null
          nome_exibicao?: string | null
          ordem?: number | null
          slug?: string | null
          status_efetivo?: never
        }
        Relationships: []
      }
      v_budget_vs_actual: {
        Row: {
          custo_orcado: number | null
          custo_real: number | null
          disciplina: string | null
          empresa_id: string | null
          horas_orcadas: number | null
          horas_reais: number | null
          id: string | null
          pct_consumido: number | null
          projeto_id: string | null
          status_orcamento: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projeto_orcamento_fases_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_orcamento_fases_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projetos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      v_extrato_tokens: {
        Row: {
          agent_key: string | null
          created_at: string | null
          custo_estimado: number | null
          empresa_id: string | null
          id: string | null
          model: string | null
          source: string | null
          tokens_input: number | null
          tokens_output: number | null
          tokens_total: number | null
          user_id: string | null
          user_nome: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_token_ledger_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      v_projeto_historico: {
        Row: {
          autor_nome: string | null
          chave: string | null
          dados: Json | null
          detalhe: string | null
          disciplina_id: string | null
          disciplina_nome: string | null
          ocorrido_em: string | null
          origem_id: string | null
          projeto_id: string | null
          tipo: string | null
        }
        Relationships: []
      }
      v_projeto_timeline: {
        Row: {
          autor_nome: string | null
          detalhe: string | null
          disciplina_id: string | null
          disciplina_nome: string | null
          ocorrido_em: string | null
          projeto_id: string | null
          tipo: string | null
        }
        Relationships: []
      }
      v_uso_tokens_anomalia_diaria: {
        Row: {
          anomalia: boolean | null
          dias_com_uso_anteriores: number | null
          empresa_id: string | null
          media_dias_anteriores: number | null
          tokens_hoje: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_token_ledger_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      v_uso_tokens_por_agente: {
        Row: {
          agent_key: string | null
          custo_estimado: number | null
          empresa_id: string | null
          eventos: number | null
          mes: string | null
          tokens_input: number | null
          tokens_output: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_token_ledger_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      v_uso_tokens_por_empresa: {
        Row: {
          custo_estimado: number | null
          empresa_id: string | null
          eventos: number | null
          mes: string | null
          tokens_input: number | null
          tokens_output: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_token_ledger_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      v_uso_tokens_por_usuario: {
        Row: {
          agent_key: string | null
          custo_estimado: number | null
          empresa_id: string | null
          eventos: number | null
          mes: string | null
          tokens_input: number | null
          tokens_output: number | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_token_ledger_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      v_uso_tokens_usuario_ciclo: {
        Row: {
          empresa_id: string | null
          limite_mensal: number | null
          role: Database["public"]["Enums"]["user_role"] | null
          solicitacao_pendente: boolean | null
          tokens_ciclo: number | null
          user_id: string | null
          user_nome: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      view_cartao_resumo: {
        Row: {
          conta_pagamento_id: string | null
          cor: string | null
          dia_fechamento: number | null
          dia_vencimento: number | null
          disponivel: number | null
          empresa_id: string | null
          id: string | null
          limite: number | null
          nome: string | null
          tipo: string | null
          usado: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cartoes_conta_pagamento_id_fkey"
            columns: ["conta_pagamento_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cartoes_conta_pagamento_id_fkey"
            columns: ["conta_pagamento_id"]
            isOneToOne: false
            referencedRelation: "view_financas_resumo"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "cartoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      view_fatura_resumo: {
        Row: {
          ano_referencia: number | null
          cartao_cor: string | null
          cartao_id: string | null
          cartao_nome: string | null
          conta_pagamento_id: string | null
          conta_pagamento_nome: string | null
          data_fim: string | null
          data_inicio: string | null
          data_pagamento: string | null
          data_vencimento: string | null
          empresa_id: string | null
          id: string | null
          mes_referencia: number | null
          qtd_despesas: number | null
          status: string | null
          valor_pago: number | null
          valor_total: number | null
        }
        Relationships: [
          {
            foreignKeyName: "faturas_cartao_id_fkey"
            columns: ["cartao_id"]
            isOneToOne: false
            referencedRelation: "cartoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_cartao_id_fkey"
            columns: ["cartao_id"]
            isOneToOne: false
            referencedRelation: "view_cartao_resumo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_conta_pagamento_id_fkey"
            columns: ["conta_pagamento_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_conta_pagamento_id_fkey"
            columns: ["conta_pagamento_id"]
            isOneToOne: false
            referencedRelation: "view_financas_resumo"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "faturas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      view_financas_resumo: {
        Row: {
          banco: string | null
          conta_id: string | null
          conta_nome: string | null
          cor: string | null
          empresa_id: string | null
          saldo_atual: number | null
          saldo_inicial: number | null
          total_entradas: number | null
          total_saidas: number | null
        }
        Insert: {
          banco?: string | null
          conta_id?: string | null
          conta_nome?: string | null
          cor?: string | null
          empresa_id?: string | null
          saldo_atual?: never
          saldo_inicial?: number | null
          total_entradas?: never
          total_saidas?: never
        }
        Update: {
          banco?: string | null
          conta_id?: string | null
          conta_nome?: string | null
          cor?: string | null
          empresa_id?: string | null
          saldo_atual?: never
          saldo_inicial?: number | null
          total_entradas?: never
          total_saidas?: never
        }
        Relationships: [
          {
            foreignKeyName: "contas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      view_folha_pagamento: {
        Row: {
          cargo: string | null
          empresa_id: string | null
          pessoa_id: string | null
          pessoa_nome: string | null
          qtd_projetos: number | null
          salario_fixo: number | null
          total_area_m2: number | null
          total_comissao: number | null
          total_receber: number | null
          valor_m2: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pessoas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _apontamento_avisar: {
        Args: { p_id: string; p_motivo: string; p_titulo: string }
        Returns: undefined
      }
      _apontamento_registrar: {
        Args: {
          p_acao: string
          p_comentario: string
          p_detalhe: string
          p_empresa: string
          p_id: string
        }
        Returns: undefined
      }
      _campo_create_account: {
        Args: {
          p_created_by: string
          p_email: string
          p_empresa_id: string
          p_nome: string
          p_obra_id: string
          p_senha: string
        }
        Returns: string
      }
      _campo_create_account_convite: {
        Args: {
          p_created_by: string
          p_email: string
          p_empresa_id: string
          p_nome: string
          p_obra_id: string
          p_token_hash: string
        }
        Returns: undefined
      }
      _campo_criar_registro: {
        Args: {
          p_antes_fechar_id?: string
          p_audio_duracao_s: number
          p_audio_path: string
          p_client_id: string
          p_data: string
          p_fotos: string[]
          p_texto: string
          p_token: string
        }
        Returns: Json
      }
      _campo_registrar_foto: {
        Args: { p_path: string; p_rdo_id: string; p_token: string }
        Returns: Json
      }
      _campo_verify_session_row: {
        Args: { p_token: string }
        Returns: {
          aceite_audio_em: string | null
          ativo: boolean
          convite_expira_em: string | null
          convite_token_hash: string | null
          created_at: string
          created_by: string | null
          email: string | null
          empresa_id: string
          id: string
          login_gerado: boolean
          must_change_senha: boolean
          nome: string
          obra_id: string
          senha_hash: string | null
          token_expira_em: string | null
          token_sessao: string | null
          ultimo_acesso: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "campo_accounts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _coordena_projetos: { Args: never; Returns: boolean }
      _cron_secret: { Args: { p_name: string }; Returns: string }
      _dia_no_mes: { Args: { p_dia: number; p_mes: string }; Returns: string }
      _disciplina_liberada: { Args: { p_disciplina: string }; Returns: boolean }
      _fatura_recalcular: { Args: { p_fatura: string }; Returns: undefined }
      _feature_catalog: { Args: never; Returns: string[] }
      _finance_display_date: {
        Args: { p_efetivacao: string; p_status: string; p_vencimento: string }
        Returns: string
      }
      _gerar_recorrencias: { Args: { p_empresa?: string }; Returns: number }
      _medicao_chave: {
        Args: { p_servico: string; p_unidade: string }
        Returns: string
      }
      _meses_da_recorrencia: {
        Args: { p_periodicidade: string }
        Returns: number
      }
      _meta_janela: {
        Args: {
          p_fim: string
          p_inicio: string
          p_recorrencia: string
          p_ref: string
        }
        Returns: Record<string, unknown>
      }
      _meta_valor: {
        Args: {
          p_empresa: string
          p_fim: string
          p_indicador: string
          p_inicio: string
          p_pessoa: string
        }
        Returns: number
      }
      _nome_do_ator: { Args: { p_profile: string }; Returns: string }
      _notif_gestao: { Args: { p_empresa: string }; Returns: string[] }
      _notif_gestao_operacional: {
        Args: { p_empresa: string }
        Returns: string[]
      }
      _notif_resp_disciplina: {
        Args: { p_disciplina: string }
        Returns: string[]
      }
      _notif_resp_projeto: { Args: { p_projeto: string }; Returns: string[] }
      _notif_resp_tarefa: { Args: { p_tarefa: string }; Returns: string[] }
      _notif_ve_financeiro: { Args: { p_empresa: string }; Returns: string[] }
      _notificar_proxima_etapa: {
        Args: { p_ator: string; p_disciplina: string }
        Returns: number
      }
      _notificar_tarefa_atribuida: {
        Args: { p_pessoa: string; p_tarefa: string }
        Returns: undefined
      }
      _ops_avaliar_contatos: { Args: never; Returns: number }
      _ops_funil_por_utm: {
        Args: { p_ate: string; p_desde: string }
        Returns: {
          ativados: number
          cadastros: number
          dia: string
          pagantes: number
          utm_campaign: string
          utm_content: string
          utm_medium: string
          utm_source: string
        }[]
      }
      _ops_nota_saude: {
        Args: {
          p_dias_sem_acesso: number
          p_em_atraso: boolean
          p_feedback_aberto: number
          p_projetos_ativos: number
          p_semanas_ativas: number
          p_usuarios_ativos_14d: number
        }
        Returns: number
      }
      _ops_sinais_saude: {
        Args: { p_janela?: string; p_janela_crons?: string }
        Returns: Json
      }
      _portal_create_account: {
        Args: {
          p_cliente_id: string
          p_created_by: string
          p_email: string
          p_empresa_id: string
          p_nome: string
          p_senha: string
        }
        Returns: undefined
      }
      _portal_create_account_convite: {
        Args: {
          p_cliente_id: string
          p_created_by: string
          p_email: string
          p_empresa_id: string
          p_nome: string
          p_token_hash: string
        }
        Returns: undefined
      }
      _portal_msg_escopo: {
        Args: {
          p_cliente_id: string
          p_empresa_id: string
          p_entrega_id: string
          p_obra_id: string
          p_projeto_id: string
        }
        Returns: {
          entrega_id: string
          obra_id: string
          projeto_id: string
        }[]
      }
      _portal_reset_password: {
        Args: { p_account_id: string; p_nova_senha: string }
        Returns: undefined
      }
      _portal_reset_password_convite: {
        Args: { p_account_id: string; p_token_hash: string }
        Returns: undefined
      }
      _projeto_pausa_abrir: {
        Args: {
          p_etapa_anterior: string
          p_motivo: string
          p_pausado_em: string
          p_pessoa: string
          p_projeto_id: string
          p_status_anterior: string
        }
        Returns: string
      }
      _projeto_pausa_fechar: {
        Args: { p_pessoa: string; p_projeto_id: string; p_retomado_em?: string }
        Returns: undefined
      }
      _registro_gravar_organizacao: {
        Args: {
          p_erro: string
          p_extraido: Json
          p_id: string
          p_status: string
          p_texto_bruto: string
          p_texto_organizado: string
        }
        Returns: undefined
      }
      _registro_iniciar_organizacao: {
        Args: { p_id: string }
        Returns: {
          antes_fechar_id: string | null
          atualizado_em: string
          audio_apagado_em: string | null
          audio_duracao_s: number | null
          audio_path: string | null
          autor_campo_account_id: string | null
          autor_nome: string
          autor_user_id: string | null
          client_id: string
          criado_em: string
          data_registro: string
          empresa_id: string
          erro: string | null
          extraido: Json
          fotos: string[]
          id: string
          obra_id: string
          rdo_id: string | null
          status: string
          texto_bruto: string | null
          texto_organizado: string | null
          tipo: string
          visivel_cliente: boolean
        }
        SetofOptions: {
          from: "*"
          to: "obra_registro"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _soft_delete_feature: { Args: { p_tabela: string }; Returns: string }
      _soft_delete_guard: { Args: { p_tabela: string }; Returns: string }
      _ultra_admin_mfa_ok: { Args: never; Returns: boolean }
      _universal_features: { Args: never; Returns: string[] }
      aceitar_convite_pendente: { Args: never; Returns: string }
      acessar_link_proposta: {
        Args: { p_acao: string; p_token: string }
        Returns: Json
      }
      admin_create_company_owner: {
        Args: { p_company_name?: string; p_email: string; p_nome: string }
        Returns: Json
      }
      admin_create_convite: {
        Args: {
          p_cargo: string
          p_email: string
          p_empresa_id: string
          p_nome?: string
        }
        Returns: string
      }
      agenda_gerar_lembretes: { Args: never; Returns: number }
      agente_pendencia_adiar: {
        Args: { p_dias: number; p_id: string }
        Returns: undefined
      }
      agente_pendencia_dispensar: { Args: { p_id: string }; Returns: undefined }
      agente_pendencia_visivel: { Args: { p_area: string }; Returns: boolean }
      agente_pendencias_atualizar: {
        Args: { p_forcar?: boolean }
        Returns: Json
      }
      agente_pendencias_detectar: {
        Args: { p_empresa?: string }
        Returns: {
          acao_sugerida: string
          area: string
          chave: string
          dados: Json
          detalhe: string
          empresa_id: string
          link: string
          projeto_id: string
          referencia_id: string
          referencia_tipo: string
          severidade: string
          tipo: string
          titulo: string
          vence_em: string
        }[]
      }
      agente_pendencias_detectar_cobranca: {
        Args: { p_empresa?: string }
        Returns: {
          acao_sugerida: string
          area: string
          chave: string
          dados: Json
          detalhe: string
          empresa_id: string
          link: string
          projeto_id: string
          referencia_id: string
          referencia_tipo: string
          severidade: string
          tipo: string
          titulo: string
          vence_em: string
        }[]
      }
      agente_pendencias_varrer: { Args: { p_empresa?: string }; Returns: Json }
      agente_pendencias_varrer_cron: { Args: never; Returns: undefined }
      agente_servico_ativo: {
        Args: { p_empresa: string; p_servico: string }
        Returns: boolean
      }
      agente_servico_definir: {
        Args: { p_ativo: boolean; p_servico: string }
        Returns: undefined
      }
      agentes_historico: {
        Args: {
          p_antes?: string
          p_limite?: number
          p_servico?: string
          p_so_falhas?: boolean
        }
        Returns: {
          autor: string
          evento: string
          evidencia: Json
          falha: boolean
          id: string
          link: string
          quando: string
          servico: string
          titulo: string
        }[]
      }
      agentes_servicos: {
        Args: never
        Returns: {
          alterado_em: string
          alterado_por: string
          ativo: boolean
          com_falha: boolean
          fontes: number
          preparados: number
          servico: string
          ultima_execucao: string
        }[]
      }
      apontamento_de_origem: {
        Args: {
          p_dados: Json
          p_mensagem?: string
          p_projeto: string
          p_registro?: string
        }
        Returns: string
      }
      apontamento_mover: {
        Args: {
          p_acao: string
          p_comentario?: string
          p_disciplina?: string
          p_id: string
        }
        Returns: string
      }
      apontamento_salvar: {
        Args: { p_dados: Json; p_id?: string; p_projeto: string }
        Returns: string
      }
      apontamentos_cobrar: { Args: { p_projeto: string }; Returns: number }
      aprovar_orcamento_agente: { Args: { p_run_id: string }; Returns: Json }
      ata_excluir: { Args: { p_id: string }; Returns: undefined }
      ata_item_decidir: {
        Args: {
          p_apontamento?: string
          p_dados?: Json
          p_decisao: string
          p_id: string
        }
        Returns: string
      }
      ata_itens_gravar: {
        Args: { p_ata: string; p_itens: Json }
        Returns: number
      }
      ata_salvar: {
        Args: {
          p_data: string
          p_projeto: string
          p_texto: string
          p_titulo: string
        }
        Returns: string
      }
      audit_log_cleanup: { Args: never; Returns: number }
      audit_log_cleanup_monitored: { Args: never; Returns: undefined }
      audit_logs_archive_old: { Args: never; Returns: number }
      autodesk_desvincular: {
        Args: { p_disciplina: string; p_recurso: string }
        Returns: undefined
      }
      autodesk_listar: {
        Args: { p_disciplina: string }
        Returns: {
          id: string
          nome: string
          url: string
        }[]
      }
      autodesk_vincular: {
        Args: {
          p_disciplina: string
          p_nome: string
          p_projeto_externo: string
          p_recurso: string
          p_tipo: string
          p_url: string
        }
        Returns: undefined
      }
      autodesk_vincular_projeto: {
        Args: {
          p_nome: string
          p_projeto: string
          p_projeto_externo: string
          p_recurso: string
          p_tipo: string
          p_url: string
        }
        Returns: undefined
      }
      avisar_admin_capacidade: { Args: { p_recurso: string }; Returns: number }
      buscar_composicoes_sinapi: {
        Args: {
          p_limite?: number
          p_regime: string
          p_termo: string
          p_uf: string
        }
        Returns: {
          codigo: number
          descricao: string
          grupo: string
          mes_base: string
          unidade: string
          valor: number
        }[]
      }
      cadastro_sem_convite_permitido: {
        Args: { p_login: string }
        Returns: boolean
      }
      cadastros_financeiros_uso: {
        Args: never
        Returns: {
          cadastro_id: string
          usos: number
        }[]
      }
      caixa_previsto: { Args: { p_semanas?: number }; Returns: Json }
      campo_aceitar_audio: { Args: { p_token: string }; Returns: Json }
      campo_convite_definir_senha: {
        Args: { p_senha: string; p_token: string }
        Returns: Json
      }
      campo_criar_tarefa: {
        Args: { p_titulo: string; p_token: string }
        Returns: Json
      }
      campo_listar_antes_fechar: { Args: { p_token: string }; Returns: Json }
      campo_listar_contas_obra: { Args: { p_obra_id: string }; Returns: Json[] }
      campo_listar_fornecedores: { Args: { p_token: string }; Returns: Json }
      campo_listar_rdos: {
        Args: { p_limite?: number; p_token: string }
        Returns: Json
      }
      campo_listar_registros: {
        Args: { p_limite?: number; p_token: string }
        Returns: Json
      }
      campo_listar_tarefas: { Args: { p_token: string }; Returns: Json }
      campo_login: { Args: { p_email: string; p_senha: string }; Returns: Json }
      campo_registrar_efetivo: {
        Args: {
          p_fornecedor_id: string
          p_fornecedor_nome: string
          p_quantidade: number
          p_rdo_id: string
          p_token: string
        }
        Returns: Json
      }
      campo_registrar_impedimento: {
        Args: {
          p_descricao: string
          p_rdo_id: string
          p_tipo: string
          p_token: string
        }
        Returns: Json
      }
      campo_registrar_medicao: {
        Args: {
          p_item: string
          p_quantidade: number
          p_rdo_id: string
          p_token: string
          p_unidade: string
        }
        Returns: Json
      }
      campo_registrar_tarefa_rdo: {
        Args: {
          p_observacao: string
          p_rdo_id: string
          p_resultado: string
          p_tarefa_id: string
          p_token: string
        }
        Returns: Json
      }
      campo_registrar_visita: {
        Args: {
          p_fornecedor_id: string
          p_fornecedor_nome: string
          p_observacao: string
          p_rdo_id: string
          p_token: string
        }
        Returns: Json
      }
      campo_responder_efetivo: {
        Args: { p_quantidade: number; p_registro_id: string; p_token: string }
        Returns: Json
      }
      campo_revogar_acesso: {
        Args: { p_account_id: string }
        Returns: undefined
      }
      campo_salvar_rdo: {
        Args: {
          p_atividades: string
          p_clima: string
          p_condicao: string
          p_data: string
          p_efetivo: number
          p_ocorrencias: string
          p_pendencias: string
          p_token: string
        }
        Returns: Json
      }
      campo_trocar_senha: {
        Args: { p_nova_senha: string; p_token: string }
        Returns: Json
      }
      campo_verify_session: { Args: { p_token: string }; Returns: Json }
      can_manage_equipe: { Args: never; Returns: boolean }
      can_view_financeiro: { Args: never; Returns: boolean }
      can_view_folha: { Args: never; Returns: boolean }
      cerebro_resumo: { Args: never; Returns: Json }
      chamado_responder: {
        Args: {
          p_anexos?: Json
          p_chamado_id: string
          p_client_msg_id?: string
          p_conteudo: string
          p_visibilidade?: string
        }
        Returns: string
      }
      chat_acao_abrir: {
        Args: { p_dominio: string; p_empresa: string; p_usuario: string }
        Returns: undefined
      }
      chat_acao_confirmar: {
        Args: { p_aprovar?: boolean; p_run_id: string; p_usuario: string }
        Returns: Json
      }
      chat_acao_preparar: {
        Args: { p_acao: string; p_dados: Json; p_id: string; p_quem: Json }
        Returns: Json
      }
      chat_acao_travar: {
        Args: { p_aprovar: boolean; p_run_id: string; p_usuario: string }
        Returns: Json
      }
      chat_tarefa_confirmar: {
        Args: { p_aprovar?: boolean; p_run_id: string; p_usuario: string }
        Returns: Json
      }
      chat_tarefa_preparar: { Args: { p_rascunho: Json }; Returns: Json }
      check_convite_rate_limit: {
        Args: { p_empresa_id: string }
        Returns: undefined
      }
      check_rate_limit: {
        Args: {
          p_bucket: string
          p_key: string
          p_max: number
          p_window: number
        }
        Returns: boolean
      }
      claim_next_job: {
        Args: { p_tipos?: string[] }
        Returns: {
          attempts: number
          completed_at: string | null
          created_at: string
          created_by: string | null
          empresa_id: string
          error: string | null
          id: string
          input: Json
          max_attempts: number
          progress: number
          result: Json | null
          stage: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["job_status"]
          tipo: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cleanup_expired_pending_signups: { Args: never; Returns: number }
      cleanup_expired_pending_signups_monitored: {
        Args: never
        Returns: undefined
      }
      cleanup_pending_signups: { Args: never; Returns: number }
      cliente_avisos_disparar: { Args: { p_modo: string }; Returns: undefined }
      clima_obras_disparar: { Args: never; Returns: undefined }
      cobranca_decidir: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      cobranca_gerar_rascunhos: {
        Args: { p_empresa?: string }
        Returns: number
      }
      cobranca_montar_abertura: {
        Args: {
          p_cliente: string
          p_contatos: string
          p_dias: number
          p_etapa: number
          p_media_atraso: number
          p_ref: string
          p_venc: string
        }
        Returns: string
      }
      comunicados_para_mim: {
        Args: never
        Returns: {
          formato: string
          id: string
          inicio: string
          link_rotulo: string
          link_url: string
          mensagem: string
          titulo: string
        }[]
      }
      conferencias_para_avisar: {
        Args: never
        Returns: {
          cliente_email: string
          cliente_nome: string
          descricao: string
          empresa_email: string
          empresa_id: string
          empresa_nome: string
          falta: number
          informe_id: string
          motivo: string
          pago_em: string
          projeto_id: string
          projeto_nome: string
          status: string
          valor: number
        }[]
      }
      confirmacao_tecnica_cron: { Args: never; Returns: undefined }
      confirmacao_tecnica_gerar: {
        Args: { p_empresa?: string }
        Returns: number
      }
      cotacao_link_consultar: { Args: { p_token_hash: string }; Returns: Json }
      cotacao_link_responder: {
        Args: {
          p_condicao: string
          p_desconto_pct: number
          p_observacoes: string
          p_prazo_dias: number
          p_token_hash: string
          p_valor: number
          p_valor_parcelado: number
        }
        Returns: Json
      }
      create_convite: {
        Args: {
          p_cargo: string
          p_email: string
          p_nome?: string
          p_pessoa_id?: string
        }
        Returns: string
      }
      create_portal_token: {
        Args: {
          p_cliente_id: string
          p_dias_validade?: number
          p_email_cliente?: string
          p_projeto_id: string
        }
        Returns: string
      }
      create_projeto_completo:
        | {
            Args: {
              p_area_m2?: number
              p_cliente_id: string
              p_codigo: string
              p_data_final?: string
              p_data_inicio?: string
              p_data_previsao?: string
              p_disciplinas?: Json
              p_localizacao?: string
              p_nome: string
              p_observacao?: string
              p_parcelas?: string
              p_prioridade?: string
              p_valor_contrato?: number
            }
            Returns: string
          }
        | {
            Args: {
              p_area_m2: number
              p_cliente_id: string
              p_codigo: string
              p_data_final: string
              p_data_inicio: string
              p_data_previsao: string
              p_disciplinas: Json
              p_localizacao: string
              p_nome: string
              p_observacao: string
              p_parcelas: string
              p_valor_contrato: number
            }
            Returns: string
          }
        | {
            Args: {
              p_cliente_id: string
              p_codigo: string
              p_data_final: string
              p_data_inicio: string
              p_data_previsao: string
              p_localizacao: string
              p_nome: string
              p_observacao: string
              p_parcelas: string
              p_responsaveis: Json
              p_valor_contrato: number
            }
            Returns: string
          }
      criar_aditivo_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_cartao_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_categoria_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_centro_custo_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_cliente_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_conta_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_despesa_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_disciplina_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_fornecedor_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_lead_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_marco_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_obra_da_estimativa: {
        Args: { p_estimativa_id: string; p_fases: Json; p_obra: Json }
        Returns: string
      }
      criar_pessoa_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_projeto_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_proposta_agente: { Args: { p_run_id: string }; Returns: Json }
      criar_receita_agente: { Args: { p_run_id: string }; Returns: Json }
      current_effective_role: { Args: never; Returns: string }
      current_impersonation: {
        Args: never
        Returns: {
          admin_id: string
          admin_role: string
          ended_at: string | null
          expires_at: string
          id: string
          ip_address: string | null
          started_at: string
          target_role: string
          user_agent: string | null
        }
        SetofOptions: {
          from: "*"
          to: "impersonation_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_pessoa_id: { Args: never; Returns: string }
      debitar_tokens: {
        Args: {
          p_agent_key: string
          p_agent_run_id: string
          p_empresa_id: string
          p_idempotency_key: string
          p_model: string
          p_tokens_input: number
          p_tokens_output: number
          p_user_id: string
        }
        Returns: {
          custo_estimado: number
          saldo_comprado: number
          saldo_plano: number
        }[]
      }
      disciplina_confirmacao_pedir: {
        Args: { p_disciplina: string }
        Returns: string
      }
      disciplina_confirmar: {
        Args: {
          p_disciplina: string
          p_observacao?: string
          p_previsao?: string
          p_resposta: string
        }
        Returns: string
      }
      disciplina_previsao_aplicar: {
        Args: { p_confirmacao: string; p_sucessoras?: Json }
        Returns: undefined
      }
      disciplina_previsao_recusar: {
        Args: { p_confirmacao: string }
        Returns: undefined
      }
      disciplinas_evidencias: {
        Args: { p_projeto?: string }
        Returns: {
          arquivo_em: string
          arquivo_sem_resposta: boolean
          arquivos_alterados: number
          arquivos_novos: number
          confirmacao_id: string
          confirmado_em: string
          confirmado_por: string
          disciplina_id: string
          fonte: string
          leitura_em: string
          leitura_ok: boolean
          observacao: string
          pasta: string
          pedido_a: string
          pedido_em: string
          pedido_id: string
          previsao: string
          previsao_aplicada: boolean
          projeto_id: string
          resposta: string
          sem_confirmacao: boolean
        }[]
      }
      dispensar_comunicado: {
        Args: { p_comunicado_id: string }
        Returns: undefined
      }
      documento_excluir: { Args: { p_id: string }; Returns: undefined }
      documento_mostrar_cliente: {
        Args: { p_id: string; p_mostrar: boolean }
        Returns: undefined
      }
      documento_salvar: {
        Args: {
          p_codigo: string
          p_disciplina?: string
          p_id?: string
          p_projeto: string
          p_titulo: string
        }
        Returns: string
      }
      documento_versao_adicionar: {
        Args: {
          p_descricao?: string
          p_documento: string
          p_revisao: string
          p_url: string
        }
        Returns: string
      }
      documento_versao_mover: {
        Args: { p_acao: string; p_id: string; p_motivo?: string }
        Returns: undefined
      }
      empresa_assinatura_suspensa: {
        Args: { p_empresa_id: string }
        Returns: boolean
      }
      empresas_origem_do_canal: { Args: { p_canal: string }; Returns: string }
      eventos_agenda_colegas: {
        Args: { p_fim: string; p_inicio: string; p_usuario_ids: string[] }
        Returns: {
          dia_inteiro: boolean
          fim: string
          id: string
          inicio: string
          titulo: string
          usuario_id: string
        }[]
      }
      excluir_empresa_retencao: {
        Args: { p_empresa_id: string; p_motivo: string }
        Returns: undefined
      }
      executar_acao_agente: { Args: { p_run_id: string }; Returns: Json }
      extrato_buscar_lancamentos: {
        Args: { p_busca?: string; p_movimento: string }
        Returns: {
          contraparte: string
          data: string
          descricao: string
          em_aberto: boolean
          id: string
          projeto: string
          taxa: number
          tipo: string
          valor: number
        }[]
      }
      extrato_conciliar: { Args: { p_pares: Json }; Returns: number }
      extrato_conciliar_varios: {
        Args: { p_itens: Json; p_movimento: string }
        Returns: undefined
      }
      extrato_desfazer: { Args: { p_movimento: string }; Returns: undefined }
      extrato_fila: {
        Args: { p_conta: string }
        Returns: {
          alvo: Json
          candidatos: Json
          criou_alvo: boolean
          data: string
          decidido_em: string
          decidido_por: string
          descricao: string
          id: string
          motivo: string
          situacao: string
          valor: number
        }[]
      }
      extrato_ignorar: {
        Args: { p_motivo: string; p_movimento: string }
        Returns: undefined
      }
      extrato_importar: {
        Args: {
          p_arquivo: string
          p_conta: string
          p_hash: string
          p_linhas: Json
        }
        Returns: {
          importacao_id: string
          ja_importado_em: string
          novas: number
          repetidas: number
        }[]
      }
      extrato_lancar: {
        Args: {
          p_categoria?: string
          p_descricao: string
          p_movimento: string
          p_projeto?: string
        }
        Returns: string
      }
      fases_do_projeto: {
        Args: { p_projeto_id: string }
        Returns: {
          disciplina: string
          id: string
        }[]
      }
      fatura_da_compra: {
        Args: { p_cartao_id: string; p_data_compra: string; p_meses?: number }
        Returns: string
      }
      fechamento_previa: { Args: { p_mes: string }; Returns: Json }
      fechar_folha_agente: { Args: { p_run_id: string }; Returns: Json }
      financeiro_visao: {
        Args: { p_data_fim?: string; p_data_inicio?: string }
        Returns: Json
      }
      find_or_create_fatura: {
        Args: { p_cartao_id: string; p_data_compra: string }
        Returns: string
      }
      gate_tokens: {
        Args: { p_empresa_id: string; p_user_id?: string }
        Returns: {
          bloqueado_motivo: string
          cota_ciclo: number
          saldo_comprado: number
          saldo_plano: number
        }[]
      }
      gerar_alertas_ambient: { Args: never; Returns: number }
      gerar_fatura: {
        Args: { p_ano: number; p_cartao_id: string; p_mes: number }
        Returns: string
      }
      gerar_notificacoes_ambient: { Args: never; Returns: number }
      gerar_notificacoes_ambient_monitored: { Args: never; Returns: undefined }
      gerar_resumo_financeiro_dia: { Args: never; Returns: number }
      gerar_resumo_financeiro_dia_monitored: { Args: never; Returns: undefined }
      get_cliente_obra_detail: {
        Args: { p_obra_id: string; p_token: string }
        Returns: Json
      }
      get_cliente_obra_orcamento: {
        Args: { p_obra_id: string; p_token: string }
        Returns: Json
      }
      get_cliente_obras: { Args: { p_token: string }; Returns: Json }
      get_cliente_projeto_detail:
        | { Args: { p_projeto_id: string }; Returns: Json }
        | { Args: { p_projeto_id: string; p_token?: string }; Returns: Json }
      get_cliente_projetos:
        | { Args: never; Returns: Json[] }
        | { Args: { p_token?: string }; Returns: Json[] }
      get_finance_categorias: {
        Args: { p_data_fim?: string; p_data_inicio?: string; p_tipo: string }
        Returns: {
          categoria_nome: string
          count: number
          valor: number
        }[]
      }
      get_finance_chart_mensal: {
        Args: { p_data_fim?: string; p_data_inicio?: string }
        Returns: {
          despesas: number
          mes: string
          receitas: number
          sort_key: string
        }[]
      }
      get_finance_chart_periodo: {
        Args: { p_data_fim?: string; p_data_inicio?: string }
        Returns: {
          bucket_label: string
          despesas: number
          receitas: number
          sort_key: string
        }[]
      }
      get_finance_stats: {
        Args: { p_data_fim?: string; p_data_inicio?: string }
        Returns: Json
      }
      get_financial_chart_data: {
        Args: {
          p_data_fim: string
          p_data_inicio: string
          p_empresa_id: string
        }
        Returns: Json
      }
      get_folha_pessoas_pii: {
        Args: { p_ids: string[] }
        Returns: {
          chaves_pix: Json
          cpf: string
          pessoa_id: string
        }[]
      }
      get_folha_preview: {
        Args: { p_ano: number; p_mes: number }
        Returns: {
          cargo: string
          detalhe_projetos: Json
          nome: string
          percentual_producao: number
          pessoa_id: string
          projetos_nomes: string[]
          salario_fixo: number
          total_area: number
          total_receber: number
          total_valor_base: number
          total_variavel: number
          valor_m2: number
        }[]
      }
      get_google_agenda_status: {
        Args: never
        Returns: {
          compartilhamento: string
          conectado: boolean
          conectado_em: string
          erro: string
          google_email: string
          lembrete_minutos: number
          sincronizado_em: string
        }[]
      }
      get_google_drive_status: {
        Args: never
        Returns: {
          conectado: boolean
          conectado_em: string
          google_email: string
        }[]
      }
      get_grupos_parcela_resumo: {
        Args: { p_grupo_ids: string[] }
        Returns: {
          grupo_parcela: string
          pagas: number
          proxima_valor: number
          proxima_venc: string
          saldo: number
          status: string
          total_original: number
          total_pago: number
          total_parcelas: number
        }[]
      }
      get_lancamentos_com_anexo: {
        Args: { p_grupos: string[]; p_lancamentos: string[] }
        Returns: string[]
      }
      get_lancamentos_kpis: {
        Args: { p_from?: string; p_to?: string }
        Returns: Json
      }
      get_lancamentos_pagina: {
        Args: {
          p_anexo?: string
          p_categorias?: string[]
          p_clientes?: string[]
          p_formas?: string[]
          p_fornecedores?: string[]
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_projetos?: string[]
          p_search?: string
          p_sort_dir?: string
          p_sort_key?: string
          p_status?: string
          p_tipo?: string
          p_to?: string
          p_valor_max?: number
          p_valor_min?: number
        }
        Returns: {
          baixa_de_id: string | null
          cartao_id: string | null
          categoria_id: string | null
          categoria_nome: string | null
          centro_custo_id: string | null
          conta_id: string | null
          conta_nome: string | null
          contraparte_id: string | null
          contraparte_nome: string | null
          contraparte_tipo: string | null
          created_at: string | null
          created_by: string | null
          data_competencia: string | null
          data_efetivacao: string | null
          data_vencimento: string | null
          deleted_at: string | null
          desconto: number | null
          descricao: string | null
          empresa_id: string | null
          fatura_id: string | null
          forma_pagamento: string | null
          grupo_parcela: string | null
          grupo_status: string | null
          grupo_tipo: string | null
          grupo_total_original: number | null
          id: string | null
          is_fatura_payment: boolean | null
          juros: number | null
          maquininha_id: string | null
          maquininha_nome: string | null
          maquininha_parcelas: number | null
          maquininha_taxa_pct: number | null
          multa: number | null
          nota_fiscal: string | null
          observacao: string | null
          parcela_numero: number | null
          parcela_total: number | null
          periodicidade: string | null
          projeto_codigo: string | null
          projeto_id: string | null
          projeto_nome: string | null
          recorrente: boolean | null
          status: string | null
          tags: string[] | null
          taxa_de_receita_id: string | null
          taxa_maquininha: number | null
          tipo: string | null
          transferencia_par_id: string | null
          updated_at: string | null
          updated_by: string | null
          valor: number | null
          valor_original: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "lancamentos"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_lancamentos_resumo: {
        Args: {
          p_anexo?: string
          p_categorias?: string[]
          p_clientes?: string[]
          p_formas?: string[]
          p_fornecedores?: string[]
          p_from?: string
          p_projetos?: string[]
          p_search?: string
          p_status?: string
          p_tipo?: string
          p_to?: string
          p_valor_max?: number
          p_valor_min?: number
        }
        Returns: Json
      }
      get_minhas_disciplinas: {
        Args: { p_pessoa_id?: string }
        Returns: {
          id: string
          labels: string[]
          links: Json
          prazo: string
          prioridade: string
          projeto_id: string
          projeto_nome: string
          responsavel_id: string
          responsavel_nome: string
          status_bucket: string
          status_raw: string
          titulo: string
        }[]
      }
      get_painel_extra: { Args: never; Returns: Json }
      get_painel_gestao: { Args: never; Returns: Json }
      get_projeto_rentabilidade_detalhe: {
        Args: { p_projeto_id: string }
        Returns: Json
      }
      get_resumo_semanal: { Args: never; Returns: Json }
      get_resumo_semanal_fatos: { Args: never; Returns: Json }
      get_titulos_posicao: { Args: { p_tipo: string }; Returns: Json }
      get_user_empresa_id: { Args: never; Returns: string }
      get_user_empresa_id_text: { Args: never; Returns: string }
      get_user_role: { Args: never; Returns: string }
      google_agenda_cron: { Args: never; Returns: undefined }
      google_agenda_lembretes_cron: { Args: never; Returns: undefined }
      guard_login_attempt: { Args: { p_email: string }; Returns: boolean }
      guardiao_margem_disparar: { Args: never; Returns: undefined }
      has_aal2: { Args: never; Returns: boolean }
      has_role: {
        Args: { allowed_roles: Database["public"]["Enums"]["user_role"][] }
        Returns: boolean
      }
      impersonation_sessions_cleanup: { Args: never; Returns: number }
      increment_ai_usage: {
        Args: {
          p_calls: number
          p_empresa_id: string
          p_tokens_input: number
          p_tokens_output: number
        }
        Returns: undefined
      }
      insert_audit_log: {
        Args: {
          p_action: string
          p_actor_email?: string
          p_actor_id?: string
          p_diff?: Json
          p_metadata?: Json
          p_target_id?: string
          p_target_table?: string
        }
        Returns: undefined
      }
      ip_da_requisicao: { Args: never; Returns: string }
      is_company_admin: { Args: never; Returns: boolean }
      is_feature_flag_enabled: { Args: { p_key: string }; Returns: boolean }
      is_impersonating: { Args: never; Returns: boolean }
      is_ultra_admin: { Args: never; Returns: boolean }
      is_ultra_admin_scoped: { Args: never; Returns: boolean }
      juntar_cadastro_financeiro: {
        Args: { p_de: string; p_para: string; p_tabela: string }
        Returns: number
      }
      lancamento_aceita_anexo: {
        Args: { p_grupo: string; p_lancamento: string; p_tipo: string }
        Returns: boolean
      }
      lembretes_para_enviar: {
        Args: never
        Returns: {
          abertura: string
          assunto: string
          cliente_email: string
          cliente_nome: string
          cobranca_id: string
          data_vencimento: string
          descricao: string
          empresa_email: string
          empresa_id: string
          empresa_nome: string
          pix_chave: string
          pix_instrucoes: string
          projeto_portal_id: string
          receita_id: string
          valor: number
        }[]
      }
      limites_empresa: {
        Args: { p_empresa_id: string }
        Returns: {
          import_habilitado: boolean
          max_leads: number
          max_obras: number
          max_projetos: number
          max_usuarios: number
          portal_habilitado: boolean
          tokens_total: number
        }[]
      }
      limpar_registros_acesso: { Args: never; Returns: number }
      limpar_transcricoes_reuniao: { Args: never; Returns: number }
      listar_agendas_colegas: {
        Args: never
        Returns: {
          compartilhamento: string
          nome: string
          usuario_id: string
        }[]
      }
      listar_clientes_paginado: {
        Args: {
          p_com_projeto?: boolean
          p_limit?: number
          p_offset?: number
          p_origem?: string
          p_search?: string
          p_sort_dir?: string
          p_sort_field?: string
          p_tem_portal?: boolean
          p_tipo_pessoa?: string
        }
        Returns: {
          chaves_pix: Json
          contas_bancarias: Json
          contato: string
          cpf_cnpj: string
          created_at: string
          email: string
          endereco: string
          id: string
          nome: string
          origem: string
          sobrenome: string
          tipo_nf: string
          tipo_pessoa: string
          total_count: number
        }[]
      }
      listar_origens_clientes: {
        Args: never
        Returns: {
          origem: string
        }[]
      }
      marcar_mensagens_portal_lidas_equipe: {
        Args: {
          p_entrega_id?: string
          p_obra_id?: string
          p_projeto_id?: string
        }
        Returns: undefined
      }
      marcar_novidades_vistas: { Args: never; Returns: undefined }
      mcp_acao_abrir: {
        Args: {
          p_client: string
          p_dominio: string
          p_empresa: string
          p_session: string
          p_usuario: string
        }
        Returns: Json
      }
      mcp_acao_buscar: {
        Args: {
          p_pai: string
          p_quem: Json
          p_session_id: string
          p_texto: string
          p_tipo: string
        }
        Returns: Json
      }
      mcp_acao_concluir: {
        Args: {
          p_gravado: Json
          p_registro: string
          p_run_id: string
          p_usuario: string
        }
        Returns: undefined
      }
      mcp_acao_confirmar: {
        Args: {
          p_aprovar?: boolean
          p_client_id: string
          p_run_id: string
          p_session_id: string
          p_usuario: string
        }
        Returns: Json
      }
      mcp_acao_def: { Args: { p_acao: string }; Returns: Json }
      mcp_acao_definir_permissao: {
        Args: { p_client_id: string; p_dominio: string; p_permitir: boolean }
        Returns: boolean
      }
      mcp_acao_desfazer: { Args: { p_run_id: string }; Returns: Json }
      mcp_acao_ensaiar: {
        Args: {
          p_acao: string
          p_dados: Json
          p_empresa: string
          p_id: string
          p_usuario: string
        }
        Returns: Json
      }
      mcp_acao_gravar: {
        Args: {
          p_acao: string
          p_dados: Json
          p_empresa: string
          p_id: string
          p_usuario: string
        }
        Returns: string
      }
      mcp_acao_gravar_documento: {
        Args: { p_antes: Json; p_id: string }
        Returns: undefined
      }
      mcp_acao_ler: {
        Args: {
          p_colunas: string[]
          p_empresa: string
          p_id: string
          p_tabela: string
        }
        Returns: Json
      }
      mcp_acao_permissao: {
        Args: { p_client_id: string; p_dominio: string }
        Returns: boolean
      }
      mcp_acao_preparar: {
        Args: {
          p_acao: string
          p_dados: Json
          p_id: string
          p_quem: Json
          p_session_id: string
        }
        Returns: Json
      }
      mcp_acao_registrar: {
        Args: {
          p_chave: string
          p_empresa: string
          p_input: Json
          p_result: Json
          p_usuario: string
        }
        Returns: Json
      }
      mcp_acao_travar: {
        Args: {
          p_aprovar: boolean
          p_client_id: string
          p_run_id: string
          p_session_id: string
          p_usuario: string
        }
        Returns: Json
      }
      mcp_acao_validar: {
        Args: { p_acao: string; p_dados: Json; p_id: string }
        Returns: undefined
      }
      mcp_consulta_bloquear: {
        Args: { p_bloquear: boolean; p_client_id: string; p_dominios: string[] }
        Returns: boolean
      }
      mcp_consulta_bloqueios: {
        Args: { p_client_id: string }
        Returns: string[]
      }
      mcp_financeiro_definir_permissao: {
        Args: { p_client_id: string; p_permitir: boolean }
        Returns: boolean
      }
      mcp_financeiro_permissao: {
        Args: { p_client_id: string }
        Returns: boolean
      }
      mcp_financeiro_preparar: {
        Args: { p_rascunho: Json; p_session_id: string }
        Returns: Json
      }
      mcp_financeiro_revisar: {
        Args: { p_aprovar: boolean; p_run_id: string }
        Returns: Json
      }
      mcp_lead_confirmar: {
        Args: {
          p_aprovar?: boolean
          p_client_id: string
          p_run_id: string
          p_session_id: string
          p_usuario: string
        }
        Returns: Json
      }
      mcp_lead_desfazer: { Args: { p_run_id: string }; Returns: Json }
      mcp_lead_preparar: {
        Args: { p_rascunho: Json; p_session_id: string }
        Returns: Json
      }
      mcp_leads_definir_permissao: {
        Args: { p_client_id: string; p_permitir: boolean }
        Returns: boolean
      }
      mcp_leads_permissao: { Args: { p_client_id: string }; Returns: boolean }
      mcp_operacao_preparar: {
        Args: {
          p_email: string
          p_id: string
          p_operacao: string
          p_quem: Json
          p_session_id: string
        }
        Returns: Json
      }
      mcp_operacao_preparar_financeiro: {
        Args: {
          p_dados: Json
          p_operacao: string
          p_quem: Json
          p_session_id: string
        }
        Returns: Json
      }
      mcp_operacao_preparar_pessoa: {
        Args: { p_dados: Json; p_quem: Json; p_session_id: string }
        Returns: Json
      }
      mcp_operacao_registrar: {
        Args: {
          p_chave: string
          p_empresa: string
          p_input: Json
          p_result: Json
          p_usuario: string
        }
        Returns: Json
      }
      mcp_operacao_revisar: {
        Args: { p_aprovar: boolean; p_run_id: string }
        Returns: Json
      }
      mcp_projetos_confirmar: {
        Args: {
          p_aprovar?: boolean
          p_client_id: string
          p_run_id: string
          p_session_id: string
          p_usuario: string
        }
        Returns: Json
      }
      mcp_projetos_definir_permissao: {
        Args: { p_client_id: string; p_permitir: boolean }
        Returns: boolean
      }
      mcp_projetos_desfazer: { Args: { p_run_id: string }; Returns: Json }
      mcp_projetos_permissao: {
        Args: { p_client_id: string }
        Returns: boolean
      }
      mcp_projetos_preparar: {
        Args: { p_rascunho: Json; p_session_id: string }
        Returns: Json
      }
      mcp_projetos_preparar_chat: {
        Args: {
          p_chave: string
          p_projeto_id: string
          p_status_destino: string
        }
        Returns: Json
      }
      mcp_projetos_revisar: {
        Args: { p_aprovar: boolean; p_run_id: string }
        Returns: Json
      }
      mcp_tarefa_edicao_confirmar: {
        Args: {
          p_aprovar?: boolean
          p_client_id: string
          p_run_id: string
          p_session_id: string
          p_usuario: string
        }
        Returns: Json
      }
      mcp_tarefa_edicao_desfazer: { Args: { p_run_id: string }; Returns: Json }
      mcp_tarefa_edicao_preparar: {
        Args: { p_rascunho: Json; p_session_id: string }
        Returns: Json
      }
      mcp_tarefas_confirmar: {
        Args: {
          p_aprovar?: boolean
          p_client_id: string
          p_run_id: string
          p_session_id: string
          p_usuario: string
        }
        Returns: Json
      }
      mcp_tarefas_definir_permissao: {
        Args: { p_client_id: string; p_permitir: boolean }
        Returns: boolean
      }
      mcp_tarefas_desfazer: { Args: { p_run_id: string }; Returns: Json }
      mcp_tarefas_permissao: { Args: { p_client_id: string }; Returns: boolean }
      mcp_tarefas_preparar: {
        Args: { p_rascunho: Json; p_session_id: string }
        Returns: Json
      }
      mcp_tarefas_revisar: {
        Args: { p_aprovar: boolean; p_excluir?: string[]; p_run_id: string }
        Returns: Json
      }
      mfa_backup_codes_remaining: { Args: never; Returns: number }
      mfa_consume_backup_code: { Args: { p_code: string }; Returns: boolean }
      mfa_generate_backup_codes: { Args: never; Returns: string[] }
      my_empresa_id: { Args: never; Returns: string }
      nivel_confianca: { Args: { p_empresa_id: string }; Returns: string }
      notificacao_email_padrao: {
        Args: { p_categoria: string }
        Returns: boolean
      }
      notificacao_push_padrao: {
        Args: { p_categoria: string }
        Returns: boolean
      }
      notificacoes_elegiveis_push: {
        Args: { p_ids: string[] }
        Returns: string[]
      }
      notificacoes_email_disparar: {
        Args: { p_modo: string }
        Returns: undefined
      }
      notificacoes_email_imediato_monitored: { Args: never; Returns: undefined }
      notificacoes_email_mencao_disparar: {
        Args: { p_ids: string[] }
        Returns: undefined
      }
      notificacoes_email_semanal_monitored: { Args: never; Returns: undefined }
      notificacoes_pendentes_email: {
        Args: { p_ids?: string[]; p_modo: string }
        Returns: {
          categoria: string
          created_at: string
          destinatario_id: string
          email: string
          empresa_id: string
          link: string
          mensagem: string
          nome: string
          notificacao_id: string
          severidade: string
          titulo: string
        }[]
      }
      notificar: {
        Args: {
          p_categoria: string
          p_destinatarios: string[]
          p_empresa_id: string
          p_expires_at?: string
          p_link?: string
          p_mensagem?: string
          p_ref_id?: string
          p_ref_tipo?: string
          p_severidade: string
          p_tipo: string
          p_titulo: string
        }
        Returns: number
      }
      notificar_aditivo_pronto: {
        Args: {
          p_empresa_id: string
          p_projeto_id: string
          p_projeto_nome: string
          p_valor: number
        }
        Returns: number
      }
      notificar_aditivos_sem_resposta: { Args: never; Returns: number }
      notificar_guardiao_sem_creditos: {
        Args: { p_empresa_id: string; p_qtd_projetos: number }
        Returns: number
      }
      notificar_ultra_admins: {
        Args: {
          p_empresa_id: string
          p_link?: string
          p_mensagem: string
          p_tipo: string
          p_titulo: string
        }
        Returns: number
      }
      novidades_publicadas: { Args: never; Returns: Json }
      obra_passaporte_conteudo: { Args: { p_obra: string }; Returns: Json }
      obra_passaporte_enviar: {
        Args: { p_obra: string; p_planta?: Json; p_planta_lida_em?: string }
        Returns: undefined
      }
      obra_passaporte_retirar: { Args: { p_obra: string }; Returns: undefined }
      obra_passaporte_situacao: {
        Args: { p_obra: string }
        Returns: {
          enviado_em: string
          mudou: boolean
          no_portal: boolean
          planta_lida_em: string
          vista_em: string
          vista_por_nome: string
        }[]
      }
      obra_projeto_bloqueio: { Args: { p_obra_id: string }; Returns: string }
      obra_relatorio_salvar: {
        Args: { p_obra: string; p_publicar?: boolean; p_texto: string }
        Returns: string
      }
      ops_agente_disparar: { Args: { p_agente_id: string }; Returns: undefined }
      ops_decidir_acao: {
        Args: {
          p_acao_id: string
          p_decisao: string
          p_motivo?: string
          p_texto?: string
        }
        Returns: {
          agente_id: string
          chave: string | null
          created_at: string
          decidida_em: string | null
          editada: boolean
          empresa_id: string | null
          evidencia: Json
          execucao_id: string | null
          executada_em: string | null
          id: string
          motivo_descarte: string | null
          prazo: string | null
          prioridade: number
          rascunho: Json | null
          resultado: Json | null
          status: string
          tipo: string
          titulo: string
        }
        SetofOptions: {
          from: "*"
          to: "ops_acoes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ops_definir_agente_ativo: {
        Args: { p_agente_id: string; p_ativo: boolean }
        Returns: undefined
      }
      ops_marcar_empresa_interna: {
        Args: { p_empresa_id: string; p_interna: boolean }
        Returns: undefined
      }
      ops_produto: { Args: never; Returns: Json }
      ops_receita: { Args: { p_dias?: number }; Returns: Json }
      ops_saude_crons: { Args: never; Returns: Json }
      ops_saude_empresas: {
        Args: never
        Returns: {
          contato_nome: string
          contato_telefone: string
          criada_em: string
          dias_sem_acesso: number
          em_atraso: boolean
          empresa_id: string
          empresa_nome: string
          estagio: string
          faixa: string
          feedback_aberto: number
          modulos_usados: number
          nota: number
          nota_7d: number
          projetos_ativos: number
          semanas_ativas: number
          situacao_cobranca: string
          ultimo_acesso: string
          usuarios: number
          usuarios_ativos_14d: number
        }[]
      }
      ops_ultimo_acesso_usuarios: {
        Args: never
        Returns: {
          ultimo_acesso: string
          user_id: string
        }[]
      }
      pagar_fatura: {
        Args: {
          p_conta_id: string
          p_data_pagamento?: string
          p_fatura_id: string
          p_idempotency_key?: string
          p_valor_pago?: number
        }
        Returns: undefined
      }
      pedir_acesso: { Args: { p_recurso: string }; Returns: number }
      pedir_ajuste_link_proposta: {
        Args: { p_mensagem: string; p_token: string }
        Returns: Json
      }
      pilar_disciplina_pausada: { Args: { p_status: string }; Returns: boolean }
      pilar_disciplina_status_canonico: {
        Args: { p_bucket: string }
        Returns: string
      }
      pilar_projeto_pausado: {
        Args: { p_projeto_id: string }
        Returns: boolean
      }
      pilar_set_ultra_admin_scope: {
        Args: { p_scoped: boolean }
        Returns: boolean
      }
      pilar_status_bucket: { Args: { p_status: string }; Returns: string }
      pode_acessar_lancamento_anexo: {
        Args: { p_escrita?: boolean; p_path: string }
        Returns: boolean
      }
      pode_acessar_proposta_pdf: {
        Args: { p_escrita?: boolean; p_path: string }
        Returns: boolean
      }
      portal_aprovar_entrega: {
        Args: { p_entrega_id: string; p_token: string }
        Returns: undefined
      }
      portal_aprovar_proposta_atomica: {
        Args: { p_projeto_id: string; p_proposta_id: string }
        Returns: undefined
      }
      portal_change_password: {
        Args: { p_nova_senha: string; p_senha_atual: string; p_token: string }
        Returns: Json
      }
      portal_contar_mensagens_nao_lidas: {
        Args: { p_token: string }
        Returns: {
          entrega_id: string
          obra_id: string
          projeto_id: string
          total: number
        }[]
      }
      portal_convite_consultar: { Args: { p_token: string }; Returns: Json }
      portal_convite_definir_senha: {
        Args: { p_senha: string; p_token: string }
        Returns: Json
      }
      portal_enviar_mensagem: {
        Args: {
          p_entrega_id?: string
          p_obra_id?: string
          p_projeto_id?: string
          p_texto: string
          p_token: string
        }
        Returns: string
      }
      portal_financeiro: { Args: { p_token: string }; Returns: Json }
      portal_get_projeto_disciplinas: {
        Args: { p_projeto_id: string; p_token: string }
        Returns: Json
      }
      portal_get_projeto_full: {
        Args: { p_projeto_id: string; p_token: string }
        Returns: Json
      }
      portal_iniciar_previa: { Args: { p_cliente_id: string }; Returns: string }
      portal_listar_aditivos: {
        Args: { p_projeto_id?: string; p_token: string }
        Returns: {
          comentario: string
          descricao: string
          enviado_em: string
          id: string
          impacto_prazo_dias: number
          motivo: string
          projeto_nome: string
          responder_ate: string
          respondido_em: string
          respondido_por: string
          resposta: string
          status: string
          valor: number
        }[]
      }
      portal_listar_atualizacoes: {
        Args: { p_projeto_id: string; p_token: string }
        Returns: {
          id: string
          publicada_em: string
          texto: string
        }[]
      }
      portal_listar_documentos: {
        Args: { p_projeto_id: string; p_token: string }
        Returns: {
          codigo: string
          disciplina: string
          id: string
          liberada_em: string
          revisao: string
          titulo: string
          url: string
        }[]
      }
      portal_listar_entregas: {
        Args: { p_projeto_id: string; p_token: string }
        Returns: {
          aprovado_ip: unknown
          aprovado_user_agent: string
          created_at: string
          created_by: string
          descricao: string
          disciplina_nome: string
          drive_url: string
          empresa_id: string
          id: string
          projeto_disciplina_id: string
          projeto_id: string
          respondido_em: string
          resposta_cliente: string
          status: string
          tipo: string
          titulo: string
          updated_at: string
        }[]
      }
      portal_listar_mensagens: {
        Args: {
          p_entrega_id?: string
          p_obra_id?: string
          p_projeto_id?: string
          p_token: string
        }
        Returns: {
          autor_nome: string
          autor_tipo: string
          created_at: string
          id: string
          lida_pelo_cliente_em: string
          texto: string
        }[]
      }
      portal_listar_relatorios_obra: {
        Args: { p_obra_id: string; p_token: string }
        Returns: {
          id: string
          publicada_em: string
          texto: string
        }[]
      }
      portal_listar_solicitacoes: {
        Args: { p_obra_id?: string; p_projeto_id?: string; p_token: string }
        Returns: {
          aprovado_ip: unknown
          aprovado_user_agent: string
          created_at: string
          descricao: string
          disciplina_nome: string
          drive_url: string
          id: string
          numero_revisao: number
          obra_id: string
          obra_nome: string
          projeto_disciplina_id: string
          projeto_id: string
          projeto_nome: string
          respondido_em: string
          respondido_por: string
          resposta_cliente: string
          revisao_anterior_id: string
          status: string
          tipo: string
          titulo: string
        }[]
      }
      portal_login: {
        Args: { p_email: string; p_senha: string }
        Returns: Json
      }
      portal_marcar_mensagens_lidas: {
        Args: {
          p_entrega_id?: string
          p_obra_id?: string
          p_projeto_id?: string
          p_token: string
        }
        Returns: undefined
      }
      portal_passaporte_obra: {
        Args: { p_com_planta?: boolean; p_obra_id: string; p_token: string }
        Returns: Json
      }
      portal_passaporte_visto: {
        Args: { p_obra_id: string; p_token: string }
        Returns: undefined
      }
      portal_registrar_pagamento_informado: {
        Args: {
          p_comprovante_nome: string
          p_comprovante_path: string
          p_data_pagamento: string
          p_observacao: string
          p_receita: string
          p_token: string
        }
        Returns: string
      }
      portal_responder_aditivo: {
        Args: {
          p_aditivo: string
          p_comentario?: string
          p_enviado_em: string
          p_nome: string
          p_resposta: string
          p_token: string
        }
        Returns: undefined
      }
      portal_sessao_leitura: { Args: { p_token: string }; Returns: Json }
      portal_solicitar_revisao_entrega: {
        Args: { p_entrega_id: string; p_resposta: string; p_token: string }
        Returns: undefined
      }
      portal_verify_session: { Args: { p_token: string }; Returns: Json }
      portal_verify_session_readonly: {
        Args: { p_token: string }
        Returns: Json
      }
      projeto_aditivo_prazo_criar: {
        Args: { p_dias: number; p_justificativa?: string; p_projeto: string }
        Returns: string
      }
      projeto_atualizacao_retirar: {
        Args: { p_id: string }
        Returns: undefined
      }
      projeto_atualizacao_salvar: {
        Args: { p_projeto: string; p_publicar?: boolean; p_texto: string }
        Returns: string
      }
      projeto_monitoramento_configurar: {
        Args: { p_fonte: string; p_permitir: boolean; p_vinculo: string }
        Returns: boolean
      }
      projeto_monitoramento_cron_disparar: { Args: never; Returns: undefined }
      projeto_monitoramento_registrar: {
        Args: {
          p_estado: string
          p_id: string
          p_lease: string
          p_snapshot?: Json
        }
        Returns: boolean
      }
      projeto_monitoramento_reivindicar: { Args: never; Returns: Json }
      projeto_monitoramento_status: {
        Args: { p_fonte: string; p_vinculo: string }
        Returns: Json
      }
      projeto_nome_ator: { Args: { p_id: string }; Returns: string }
      projeto_parcelas_elegiveis: {
        Args: { p_cliente: string; p_empresa: string; p_projeto: string }
        Returns: {
          descricao: string
          grupo: string
          grupo_id: string
          id: string
          valor: number
          vencimento: string
        }[]
      }
      projeto_prazo_avisar: { Args: { p_projeto: string }; Returns: number }
      projetos_com_escopo_estourado: {
        Args: never
        Returns: {
          custo_orcado: number
          despesas_diretas: number
          empresa_id: string
          nome: string
          projeto_id: string
        }[]
      }
      proposta_link_digest: { Args: { p_proposta_id: string }; Returns: string }
      prospec_config_salvar: {
        Args: { p_ativo: boolean; p_teto: number }
        Returns: undefined
      }
      prospec_enriquecedor_disparar: { Args: never; Returns: undefined }
      prospec_fila_pausada: { Args: never; Returns: boolean }
      prospec_followups: {
        Args: { p_dias?: number; p_limite?: number }
        Returns: {
          canal: string
          cidade: string
          confianca_contato: string
          contato_nome: string
          email: string
          fila_em: string
          id: string
          nome: string
          nota_encaixe: number
          segmento: string
          segmento_teste: boolean
          site: string
          status: string
          telefone_e164: string
          tipo_telefone: string
          ultimo_contato_em: string
        }[]
      }
      prospec_leads_para_enriquecer: {
        Args: { p_limite?: number }
        Returns: {
          cnpj: string
          id: string
        }[]
      }
      prospec_mapeador_disparar: { Args: never; Returns: undefined }
      prospec_montar_fila: {
        Args: { p_canal?: string; p_limite?: number }
        Returns: number
      }
      prospec_proximas_celulas: {
        Args: never
        Returns: {
          cidade: string
          id: string
          regiao: string
          segmento: string
          uf: string
        }[]
      }
      prospec_registrar: {
        Args: {
          p_canal?: string
          p_contato_nome?: string
          p_lead: string
          p_modelo?: string
          p_resultado: string
          p_texto?: string
        }
        Returns: undefined
      }
      prospec_registrar_busca: {
        Args: { p_celula: string; p_erro?: string; p_leads: Json }
        Returns: number
      }
      prospec_registrar_enriquecimento: {
        Args: {
          p_ajuste_nota?: number
          p_cnae: string
          p_decisor: string
          p_lead: string
          p_razao_social: string
        }
        Returns: undefined
      }
      prospec_resultados: {
        Args: never
        Returns: {
          chave: string
          dimensao: string
          enviados: number
          respostas: number
          reunioes: number
        }[]
      }
      publicar_link_proposta: { Args: { p_versao_id: string }; Returns: string }
      publicar_release: { Args: { p_release_id: string }; Returns: number }
      rate_limit_cleanup: { Args: never; Returns: undefined }
      rate_limit_cleanup_monitored: { Args: never; Returns: undefined }
      recalc_disciplina_status_por_checklist: {
        Args: { p_disciplina_id: string }
        Returns: undefined
      }
      recalc_grupo_parcela_status: {
        Args: { p_grupo_id: string }
        Returns: undefined
      }
      reconciliar_assinaturas_disparar: { Args: never; Returns: undefined }
      regenerate_convite_token: {
        Args: { p_convite_id: string }
        Returns: string
      }
      registrar_acesso_ultra_admin: {
        Args: {
          p_action: string
          p_empresa_alvo: string
          p_metadata?: Json
          p_target_id?: string
          p_target_type?: string
        }
        Returns: undefined
      }
      registrar_dispositivo: {
        Args: { p_descricao: string; p_dispositivo_id: string }
        Returns: boolean
      }
      registrar_heartbeat_agente: {
        Args: { p_agent_type: string; p_detail?: Json; p_status: string }
        Returns: undefined
      }
      registro_audio_limpar_disparar: { Args: never; Returns: undefined }
      registro_audio_para_apagar: { Args: { p_limite?: number }; Returns: Json }
      request_data_deletion: { Args: { p_motivo?: string }; Returns: string }
      request_data_export: { Args: never; Returns: Json }
      resolver_solicitacao_tokens: {
        Args: {
          p_aprovar: boolean
          p_novo_limite?: number
          p_solicitacao_id: string
        }
        Returns: undefined
      }
      retencao_pos_trial_disparar: { Args: never; Returns: undefined }
      reverificar_documentos_disparar: { Args: never; Returns: undefined }
      revogar_link_proposta: { Args: { p_versao_id: string }; Returns: boolean }
      rpc_apagar_notificacoes_comentario: {
        Args: {
          p_comentario_id: string
          p_entidade_id: string
          p_entidade_tipo: string
        }
        Returns: number
      }
      rpc_atualizar_status_atrasados: { Args: never; Returns: Json }
      rpc_avaliar_fornecedor: {
        Args: {
          p_comentario?: string
          p_demora?: number
          p_prazo?: number
          p_preco?: number
          p_proposta_id: string
          p_qualidade?: number
        }
        Returns: number
      }
      rpc_buscar_duplicatas: {
        Args: {
          p_contraparte_id?: string
          p_data: string
          p_descricao: string
          p_excluir_id?: string
          p_grupo_parcela?: string
          p_nota_fiscal?: string
          p_tipo: string
          p_valor: number
        }
        Returns: {
          confianca: string
          contraparte_nome: string
          data_vencimento: string
          descricao: string
          id: string
          motivo: string
          nota_fiscal: string
          status: string
          valor: number
        }[]
      }
      rpc_calcular_wip: {
        Args: { p_ano: number; p_mes: number }
        Returns: number
      }
      rpc_concluir_marco_cobranca: {
        Args: { p_data?: string; p_marco_id: string }
        Returns: string
      }
      rpc_concluir_revisao: {
        Args: { p_concluida_em?: string; p_revisao_id: string }
        Returns: undefined
      }
      rpc_confirmar_cobranca_aditivo: {
        Args: {
          p_aceite?: string
          p_aditivo: string
          p_grupo?: string
          p_parcelas?: number
          p_previa: Json
          p_vencimento?: string
        }
        Returns: Json
      }
      rpc_converter_lead_cliente: {
        Args: { p_lead_id: string; p_omit_cnpj?: boolean }
        Returns: string
      }
      rpc_converter_proposta_projeto: {
        Args: { p_proposta_id: string }
        Returns: string
      }
      rpc_criar_aditivo_projeto: {
        Args: {
          p_descricao: string
          p_disciplina_id?: string
          p_entrega_id?: string
          p_motivo: string
          p_projeto_id: string
          p_registro_id?: string
          p_valor: number
        }
        Returns: string
      }
      rpc_criar_convite_cotacao: {
        Args: {
          p_cotacao_id: string
          p_fornecedor_id?: string
          p_fornecedor_nome?: string
          p_validade_dias?: number
        }
        Returns: Json
      }
      rpc_criar_transferencia: {
        Args: {
          p_conta_destino_id: string
          p_conta_origem_id: string
          p_data: string
          p_descricao?: string
          p_observacao?: string
          p_status?: string
          p_valor: number
        }
        Returns: string
      }
      rpc_custo_real_projeto: { Args: { p_projeto_id: string }; Returns: Json }
      rpc_daily_maintenance: { Args: never; Returns: Json }
      rpc_dashboard_rentabilidade: { Args: never; Returns: Json }
      rpc_decidir_pagamento_informado: {
        Args: {
          p_confirmar: boolean
          p_conta?: string
          p_data?: string
          p_id: string
          p_motivo?: string
        }
        Returns: undefined
      }
      rpc_definir_causa_revisao: {
        Args: { p_causa: string; p_revisao_id: string }
        Returns: undefined
      }
      rpc_editar_transferencia: {
        Args: {
          p_conta_destino_id: string
          p_conta_origem_id: string
          p_data: string
          p_descricao?: string
          p_id: string
          p_observacao?: string
          p_status?: string
          p_valor: number
        }
        Returns: undefined
      }
      rpc_enviar_aditivo_cliente: {
        Args: {
          p_aditivo: string
          p_descricao: string
          p_impacto_prazo_dias: number
          p_motivo: string
          p_responder_ate: string
        }
        Returns: undefined
      }
      rpc_excluir_projeto: { Args: { p_id: string }; Returns: undefined }
      rpc_excluir_transferencia: { Args: { p_id: string }; Returns: undefined }
      rpc_faturar_marco: { Args: { p_marco_id: string }; Returns: string }
      rpc_fornecedor_entregas: {
        Args: { p_fornecedor_id?: string }
        Returns: Json
      }
      rpc_gerar_alertas: { Args: never; Returns: number }
      rpc_gerar_despesas_recorrentes: { Args: never; Returns: number }
      rpc_gerar_parcelas_dia_fixo: {
        Args: {
          p_dia_fixo: number
          p_num_parcelas: number
          p_projeto_id: string
        }
        Returns: number
      }
      rpc_gerar_parcelas_projeto: {
        Args: {
          p_intervalo_dias?: number
          p_num_parcelas?: number
          p_projeto_id: string
        }
        Returns: number
      }
      rpc_grupo_parcela_criar: {
        Args: {
          p_cartao_id?: string
          p_categoria_id?: string
          p_centro_custo_id?: string
          p_conta_id?: string
          p_contraparte_id?: string
          p_descricao: string
          p_forma_pagamento?: string
          p_num_parcelas: number
          p_observacao?: string
          p_periodicidade?: string
          p_primeira_data: string
          p_projeto_id?: string
          p_tags?: string[]
          p_tipo_lancamento: string
          p_total: number
        }
        Returns: string
      }
      rpc_grupo_parcela_editar_em_aberto: {
        Args: {
          p_grupo_id: string
          p_nova_categoria_id?: string
          p_nova_conta_id?: string
          p_nova_observacao?: string
          p_novo_centro_custo_id?: string
          p_novo_valor_parcela?: number
        }
        Returns: number
      }
      rpc_grupo_parcela_quitar_antecipado: {
        Args: {
          p_conta_id?: string
          p_data_pagamento?: string
          p_desconto_total?: number
          p_grupo_id: string
          p_quantidade?: number
        }
        Returns: number
      }
      rpc_grupo_parcela_renegociar: {
        Args: {
          p_grupo_id: string
          p_nova_primeira_data: string
          p_novo_num_parcelas: number
          p_novo_total: number
          p_observacao?: string
        }
        Returns: string
      }
      rpc_lancamento_set_rateio: {
        Args: {
          p_lancamento_id: string
          p_rateios: Json
          p_tipo_lancamento: string
        }
        Returns: number
      }
      rpc_lancamentos_criar: {
        Args: { p_linhas: Json; p_rateios?: Json; p_tipo: string }
        Returns: string[]
      }
      rpc_meta_historico: {
        Args: { p_meta_id: string; p_periodos?: number }
        Returns: {
          atual: number
          janela_fim: string
          janela_inicio: string
          restrito: boolean
        }[]
      }
      rpc_metas_progresso: {
        Args: { p_ref?: string }
        Returns: {
          atual: number
          janela_fim: string
          janela_inicio: string
          meta_id: string
          restrito: boolean
        }[]
      }
      rpc_notificar_mencao: {
        Args: {
          p_comentario_id?: string
          p_entidade_id: string
          p_entidade_tipo: string
          p_mencionados: string[]
          p_preview: string
          p_todos?: boolean
        }
        Returns: number
      }
      rpc_notificar_proxima_etapa: {
        Args: { p_disciplina_id: string }
        Returns: number
      }
      rpc_obra_ambiente_marcar: {
        Args: {
          p_etapa: string
          p_nome_lido: string
          p_obra_id: string
          p_pavimento: string
          p_situacao: string
          p_x: number
          p_y: number
        }
        Returns: string
      }
      rpc_obra_despesa_excluir: { Args: { p_id: string }; Returns: undefined }
      rpc_obra_despesa_salvar: {
        Args: {
          p_comprovante_url?: string
          p_confirmada_portal?: boolean
          p_data: string
          p_descricao: string
          p_fornecedor_id?: string
          p_id?: string
          p_obra_frente_id?: string
          p_obra_id: string
          p_pago_por?: string
          p_quantidade?: number
          p_unidade?: string
          p_valor: number
        }
        Returns: {
          comprovante_url: string | null
          confirmada_portal: boolean
          created_at: string
          created_by: string
          data: string
          deleted_at: string | null
          descricao: string
          empresa_id: string
          fornecedor_id: string | null
          id: string
          obra_frente_id: string | null
          obra_id: string
          pago_por: string | null
          quantidade: number | null
          tipo: string
          unidade: string | null
          updated_at: string
          updated_by: string | null
          valor: number
        }
        SetofOptions: {
          from: "*"
          to: "obra_conta_lancamento"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rpc_obra_medicao_aprovar: {
        Args: {
          p_confirmada_portal?: boolean
          p_data: string
          p_id: string
          p_pago_por?: string
          p_quantidade: number
        }
        Returns: string
      }
      rpc_obra_solicitacao_compra: {
        Args: { p_acao: string; p_dados?: Json; p_obra_id: string }
        Returns: Json
      }
      rpc_pausar_disciplina: {
        Args: { p_disciplina_id: string; p_motivo: string }
        Returns: string
      }
      rpc_pausar_projeto: {
        Args: { p_motivo: string; p_projeto_id: string }
        Returns: string
      }
      rpc_perfil_publico: {
        Args: { p_pessoa_id: string }
        Returns: {
          avatar_url: string
          cargo: string
          disciplinas: Json
          email: string
          id: string
          nome: string
          tem_conta: boolean
        }[]
      }
      rpc_prever_cobranca_aditivo: {
        Args: {
          p_aditivo: string
          p_grupo?: string
          p_parcelas?: number
          p_vencimento?: string
        }
        Returns: Json
      }
      rpc_projeto_rentabilidade: {
        Args: { p_projeto_id: string }
        Returns: Json
      }
      rpc_registrar_atividade_projeto: {
        Args: {
          p_anexo?: string
          p_avaliar_cobranca?: boolean
          p_disciplina?: string
          p_duracao?: number
          p_fornecedor?: string
          p_local_canal?: string
          p_ocorrido: string
          p_projeto: string
          p_proximo_passo?: string
          p_responsavel?: string
          p_resultado: string
          p_resumo: string
          p_tipo: string
        }
        Returns: string
      }
      rpc_registrar_pagamento: {
        Args: {
          p_conta: string
          p_data: string
          p_desconto?: number
          p_id: string
          p_juros?: number
          p_multa?: number
          p_principal: number
          p_saldo?: number
          p_tipo: string
        }
        Returns: string
      }
      rpc_registrar_revisao: {
        Args: {
          p_causa?: string
          p_disciplina_id: string
          p_motivo: string
          p_solicitada_em?: string
        }
        Returns: string
      }
      rpc_reordenar_projetos: { Args: { p_ids: string[] }; Returns: undefined }
      rpc_restaurar: {
        Args: { p_id: string; p_tabela: string }
        Returns: undefined
      }
      rpc_restaurar_projeto: { Args: { p_id: string }; Returns: undefined }
      rpc_resumo_aditivos_projeto: {
        Args: { p_projeto: string }
        Returns: Json
      }
      rpc_retomar_disciplina: {
        Args: { p_disciplina_id: string }
        Returns: undefined
      }
      rpc_retomar_projeto: {
        Args: { p_etapa_id?: string; p_projeto_id: string }
        Returns: undefined
      }
      rpc_revogar_convite_cotacao: {
        Args: { p_convite_id: string }
        Returns: undefined
      }
      rpc_salvar_marcos_cobranca: {
        Args: { p_marcos: Json; p_projeto_id: string }
        Returns: number
      }
      rpc_salvar_proposta_disciplinas: {
        Args: { p_disciplinas: Json; p_proposta_id: string }
        Returns: undefined
      }
      rpc_soft_delete: {
        Args: { p_id: string; p_tabela: string }
        Returns: undefined
      }
      rpc_soft_delete_grupo: {
        Args: { p_grupo: string; p_tabela: string }
        Returns: number
      }
      rpc_sync_metas: { Args: never; Returns: number }
      segredo_do_conector: { Args: never; Returns: string }
      senha_atende_politica: { Args: { p_senha: string }; Returns: boolean }
      sentry_cron_checkin: {
        Args: {
          p_check_in_id?: string
          p_monitor_slug: string
          p_status: string
        }
        Returns: string
      }
      set_access_profile: {
        Args: { p_perfil: string; p_user_id: string }
        Returns: undefined
      }
      set_disciplina_status: {
        Args: { p_bucket: string; p_disciplina_id: string }
        Returns: undefined
      }
      set_equipe_delegado: {
        Args: { p_delegado: boolean; p_user_id: string }
        Returns: undefined
      }
      set_financeiro_delegado: {
        Args: { p_delegado: boolean; p_user_id: string }
        Returns: undefined
      }
      set_google_agenda_calendario_visivel: {
        Args: { p_id: string; p_visivel: boolean }
        Returns: undefined
      }
      set_google_agenda_compartilhamento: {
        Args: { p_modo: string }
        Returns: undefined
      }
      set_google_agenda_lembrete: {
        Args: { p_minutos: number }
        Returns: undefined
      }
      set_metas_delegado: {
        Args: { p_delegado: boolean; p_user_id: string }
        Returns: undefined
      }
      set_modulos_ocultos: {
        Args: { p_alvo: string; p_modulos: string[]; p_usuario_id: string }
        Returns: undefined
      }
      set_onboarding_state: { Args: { patch: Json }; Returns: Json }
      set_painel_layout: { Args: { p_layout: Json }; Returns: undefined }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      solicitar_mais_tokens: {
        Args: { p_limite_sugerido?: number; p_mensagem?: string }
        Returns: string
      }
      somar_dias_uteis: {
        Args: { p_de: string; p_dias: number }
        Returns: string
      }
      start_impersonation: {
        Args: { p_ip?: string; p_target_role: string; p_user_agent?: string }
        Returns: string
      }
      stop_impersonation: { Args: never; Returns: undefined }
      sync_disciplina_responsaveis: {
        Args: { p_disciplina_id: string; p_pessoa_ids: string[] }
        Returns: undefined
      }
      trial_expiry_disparar: { Args: never; Returns: undefined }
      ultra_admin_definir_nivel_override: {
        Args: { p_empresa_id: string; p_motivo: string; p_nivel: string }
        Returns: undefined
      }
      ultra_admin_estender_trial: {
        Args: {
          p_empresa_id: string
          p_motivo: string
          p_novo_trial_ends_at: string
        }
        Returns: undefined
      }
      ultra_admin_listar_pedidos_exclusao: {
        Args: never
        Returns: {
          empresa_id: string
          empresa_nome: string
          id: string
          motivo: string
          notes: string
          prazo_em: string
          processed_at: string
          requested_at: string
          status: string
          titular_email: string
          titular_nome: string
          unico_admin: boolean
          user_id: string
        }[]
      }
      ultra_admin_listar_retencao: {
        Args: never
        Returns: {
          aviso_60d_enviado: boolean
          aviso_85d_enviado: boolean
          dias_em_leitura: number
          empresa_id: string
          empresa_nome: string
          leitura_desde: string
          preservar_dados: boolean
        }[]
      }
      ultra_admin_listar_trials: {
        Args: never
        Returns: {
          dias_restantes: number
          documento_tipo: string
          documento_verificacao: string
          empresa_id: string
          empresa_nome: string
          max_obras: number
          max_projetos: number
          max_usuarios: number
          nivel: string
          nivel_override: string
          nivel_override_motivo: string
          obras_ativas: number
          preservar_dados: boolean
          projetos_ativos: number
          razao_social: string
          razao_social_divergente: boolean
          tokens_gastos: number
          tokens_total: number
          trial_ends_at: string
          trial_estendido_motivo: string
          usuarios: number
        }[]
      }
      ultra_admin_marcar_preservar_dados: {
        Args: { p_empresa_id: string; p_motivo: string; p_preservar: boolean }
        Returns: undefined
      }
      update_company_features: {
        Args: { p_features: Json }
        Returns: undefined
      }
      update_projeto_completo: {
        Args: {
          p_area_m2?: number
          p_cliente_id: string
          p_codigo: string
          p_data_final?: string
          p_data_inicio?: string
          p_data_previsao?: string
          p_disciplinas?: Json
          p_localizacao?: string
          p_nome: string
          p_observacao?: string
          p_parcelas?: string
          p_prioridade?: string
          p_projeto_id: string
          p_status?: string
          p_valor_contrato?: number
        }
        Returns: undefined
      }
      update_user_access: {
        Args: { p_role: string; p_user_id: string }
        Returns: undefined
      }
      user_agent_da_requisicao: { Args: never; Returns: string }
      user_has_feature: {
        Args: { p_feature: string; p_min_level?: string }
        Returns: boolean
      }
      vincular_pessoa_conta: {
        Args: { p_pessoa_id: string; p_profile_id: string }
        Returns: undefined
      }
    }
    Enums: {
      agent_run_status:
        | "queued"
        | "running"
        | "pending_review"
        | "approved"
        | "executed"
        | "rejected"
        | "failed"
      job_status: "pending" | "running" | "completed" | "failed"
      status_empresa: "active" | "suspended" | "cancelled"
      status_financeiro:
        | "Pendente"
        | "Pago"
        | "Recebido"
        | "Atrasado"
        | "Cancelado"
      status_projeto:
        | "Planejamento"
        | "Execução"
        | "Paralisado"
        | "Concluído"
        | "Cancelado"
        | "Em andamento"
        | "Revisão"
      tipo_categoria: "Receita" | "Despesa"
      user_role:
        | "user"
        | "admin"
        | "ultra_admin"
        | "owner"
        | "coordenador"
        | "colaborador"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      agent_run_status: [
        "queued",
        "running",
        "pending_review",
        "approved",
        "executed",
        "rejected",
        "failed",
      ],
      job_status: ["pending", "running", "completed", "failed"],
      status_empresa: ["active", "suspended", "cancelled"],
      status_financeiro: [
        "Pendente",
        "Pago",
        "Recebido",
        "Atrasado",
        "Cancelado",
      ],
      status_projeto: [
        "Planejamento",
        "Execução",
        "Paralisado",
        "Concluído",
        "Cancelado",
        "Em andamento",
        "Revisão",
      ],
      tipo_categoria: ["Receita", "Despesa"],
      user_role: [
        "user",
        "admin",
        "ultra_admin",
        "owner",
        "coordenador",
        "colaborador",
      ],
    },
  },
} as const

