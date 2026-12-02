# Fluxograma do ciclo de vida do chamado (§5.7)

```mermaid
stateDiagram-v2
    [*] --> AguardandoAprovacao: abertura (serviço exige aprovação)
    [*] --> Novo: abertura (sem aprovação)
    AguardandoAprovacao --> Novo: aprovar (GES/COO)
    AguardandoAprovacao --> Reprovado: reprovar (GES/COO, motivo)
    Novo --> EmAtendimento: assumir (N1/N2, grava 1ª resposta)
    Novo --> Cancelado: cancelar (USU/TI, motivo)
    EmAtendimento --> AguardandoUsuario: pergunta (pausa SLA)
    EmAtendimento --> AguardandoTerceiro: protocolo (pausa SLA)
    EmAtendimento --> EscaladoN2: escalar (N1, motivo e testes)
    EmAtendimento --> Resolvido: resolver (solução, causa, tempo)
    EscaladoN2 --> EmAtendimento: assumir (N2)
    AguardandoUsuario --> EmAtendimento: retomar (N1/N2/USU)
    AguardandoUsuario --> Resolvido: sistema (3 dias úteis sem resposta)
    AguardandoTerceiro --> EmAtendimento: retomar (N1/N2)
    Resolvido --> Fechado: avaliar (USU) ou sistema (72 h)
    Resolvido --> Reaberto: reabrir (USU, ≤5 dias, ≤2 vezes)
    Reaberto --> EmAtendimento: assumir (N1/N2)
    Fechado --> [*]
    Cancelado --> [*]
    Reprovado --> [*]
```

Estados finais: `Fechado`, `Cancelado`, `Reprovado`. Qualquer transição fora desta tabela retorna 422.
Total: 10 status e 15 transições (as 2 entradas de abertura não contam).

Terceira reabertura: não há seta; o sistema cria novo chamado com `chamado_origem_id` e fecha o original (RN09, §5.8).
