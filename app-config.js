// Configuração do app da Camomila Uniformes.
// Para criar o app de outro cliente, copie o projeto e troque só este arquivo, config.js e a pasta assets/.
window.APP_CONFIG = {
  // Identificação
  // créditos extras do Camom Magic, dados uma vez só (to: 'admin' = conta de administrador, ou lista de usuários)
  creditGrants: [{ id: '2026-12-11-200', to: 'admin', amount: 200 }],
  trialEnd: '2026-12-25',
  dailyCheer: { to: ['camila'], text: 'FORÇA PRA ENFRENTAR O DIA', days: { '2026-12-21': 'Sua última semana de misericórdia. 🙏 Até sexta o app é de graça. Depois disso, nem o Papai Noel te salva. 🎅💸', '2026-12-22': 'Sua última semana de misericórdia. 🙏 Aproveite: até sexta o app funciona na base da fé. Depois, só na base do Pix. 📲', '2026-12-23': 'Sua última semana de misericórdia. 🙏 O Cadu rezou, jejuou e decidiu: até sexta é por conta dele. Depois disso, só acertando os pormenores. 😇', '2026-12-24': 'Sua última semana de misericórdia. 🙏 Até sexta tá liberado. Depois disso o app entra em greve até alguém acertar os pormenores. 🪧😅', '2026-12-17': 'Deus ouviu suas orações. Cadu teve piedade de você e te concedeu mais 2 dias de acesso grátis. Depois disso, só acertando os pormenores.' } }, // mensagem do dia: 1 vez por dia só para estes usuários (vale para PC e celular juntos). Para tirar: dailyCheer: null           // fim do uso grátis (aviso para todos). Para tirar o aviso: trialEnd: null
  developers: ['cadu', 'teste.cadu'],             // programador (START DESIGN): crédito ilimitado no Camom Magic e único que libera créditos
  name: 'CAMOMILA UNIFORMES',
  shortName: 'Camomila',
  workspace: 'camomila',             // espaço da Camomila no banco de dados
  loginDomain: 'login.camomila.app', // usado só por trás, para o login seguro; a pessoa nunca vê

  // Aparência — logo oficial da Camomila e cores da marca: grafite, amarelo camomila, verde folha e creme.
  logo: 'assets/logo.png',            // logo para fundo escuro (letras em creme)
  logoPrint: 'assets/logo-print.png', // logo original, para fundo claro (login e PDFs)
  colors: {
    accent: '#f5c518',                  // amarelo camomila: área PRODUÇÃO PRÓPRIA
    accentText: '#2a2420',
    accentTerceirizacao: '#8cc152',     // verde folha: área TERCEIRIZAÇÃO (para não confundir as duas)
    accentTextTerceirizacao: '#16220b',
    printAccent: '#4e8a10',             // verde da folha nos PDFs (lê bem no papel branco)
    bg: '#1d1a18',
    panel: '#272320',
    panel2: '#322d29',
    text: '#f6f1e8',
    muted: '#b3a99d',
    line: '#463f39',
  },

  // Contato que vai no rodapé do orçamento, da OS e dos PDFs (pode mudar em Configurações › Empresa)
  company: { name: 'Camomila Uniformes', phone: '(47) 99980-0072', instagram: '@camomilauniformes' },

  // Áreas e abas ligadas (desligue com false o que este cliente não usa).
  // producao / terceirizacao = as duas áreas separadas; as outras abas aparecem dentro de cada área.
  tabs: {
    producao: true, orcamentos: true, os: true, terceirizacao: false, // a Camomila não terceiriza clientes: true, custos: true,
    financeiro: true, relatorios: true, agenda: true, config: true,
  },

  // Valores iniciais (a Camomila pode editar tudo depois em Configurações)
  defaults: {
    products: ['Fardamento', 'Camisa', 'Calça', 'Bandeira', 'Bordado'],
    services: [
      { name: 'Impressão', price: 0, active: true },
      { name: 'Estampa', price: 0, active: true },
      { name: 'Corte', price: 0, active: true },
      { name: 'Bordado', price: 0, active: false },
    ],
    stages: ['Aguardando arte', 'Corte', 'Impressão', 'Estampa', 'Acabamento', 'Pronto para entrega', 'Entregue'],
    costCategories: ['Funcionários', 'Energia', 'Costureira (fora)', 'Terceirização paga a outros', 'Tinta', 'Papel', 'Malha / tecido', 'Outros'],
    // Ordem de serviço: sugestões que aparecem ao digitar (ela pode escrever qualquer outro)
    osModels: ['Camiseta', 'Baby look', 'Regata', 'Polo', 'Camisa social', 'Jaleco', 'Avental', 'Calça', 'Bermuda', 'Short', 'Moletom', 'Jaqueta', 'Boné'],
    osFabrics: ['100% poliéster (sublimada)', 'Dry fit', 'PV', 'Algodão', 'Piquet', 'Helanca', 'Tactel', 'Brim', 'Oxford', 'Microfibra'],
    osSizes: ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG'],
    osKidsSizes: ['2', '4', '6', '8', '10', '12', '14', '16'],
    osSectors: ['Mesa', 'Corte', 'Estampa', 'Costura'],
    dueDays: 7,          // prazo de entrega padrão, em dias úteis
    quoteValidity: 15,   // validade do orçamento, em dias
    pendingDays: 7,      // avisar cliente com pagamento pendente há X dias
    notifyTime: '08:00', // horário dos avisos de prazo e pagamento
  },
};
