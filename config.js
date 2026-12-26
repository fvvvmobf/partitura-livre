/* ÚNICO lugar para mudar endereços e escolhas do site.
   Os caminhos podem ser relativos a esta página ou completos (https://...).
   O padrão serve para o computador e para a hospedagem, se as pastas ficarem lado a lado:
     alguma-pasta/site/   alguma-pasta/acervo/   alguma-pasta/catalogo.json            */
window.CONFIG = {
  baseAcervo: "./",            // pasta onde estão catalogo.json e acervo/
  catalogo: "catalogo-completo.json", // nome do catálogo dentro de baseAcervo

  // Lista leve, para a página abrir rápido. Fica dentro da pasta do site.
  // Quando o catálogo mudar, gere de novo com ferramentas/gerar-dados.py.
  // Vazio ("") faz o site ler direto o catálogo.
  lista: "dados/lista.json",

  // Arquivos opcionais com mais dados das peças, no formato {"id da peça": {campos}}.
  // Deixe [] quando os dados já estiverem no catálogo.
  extras: [],

  // Para onde vai quem quer avisar sobre direitos autorais. Aceita uma página https,
  // um formulário https ou "mailto:alguem@exemplo.com". Vazio ("") esconde os links.
  // Se houver {peca} no endereço, ali entram título, compositor e link da peça.
  avisos: "https://docs.google.com/forms/d/e/1FAIpQLSeYXJ1WQbV3pHhZIAhjOkIOqetX90tg6WEK9oNHR6VEJC1Scw/viewform?usp=pp_url&entry.1775191947={peca}",

  // Peças retiradas do site. Coloque aqui o id, que aparece no link depois de #peca=
  // Exemplo: ["piano-fulano-valsa", "violao-sicrano-estudo"]
  retiradas: [
    "piano-scarlatti-sonata-em-si-menor-k-27",
    "piano-chopin-sonata-para-piano-no-2-em-si-bemol-menor-op-35-com-a-marcha-funebre",
    "piano-chopin-sonata-para-piano-no-3-em-si-menor-op-58",
    "piano-schubert-cinco-dancas-alemas-landler-d-366",
    "piano-liszt-rapsodia-hungara-no-2",
    "piano-liszt-la-campanella",
    "piano-debussy-cancao-de-ninar-de-jimbo-children-s-corner",
    "piano-debussy-os-sons-e-os-perfumes-giram-no-ar-da-tarde-preludios-livro-i-no-4",
    "piano-albeniz-rondena-iberia",
    "piano-czerny-escola-da-velocidade-op-299-no-7",
    "piano-czerny-escola-da-velocidade-op-299-no-10",
    "violino-boulanger-noturno-violino-e-piano",
    "violino-rieding-concerto-em-sol-maior-op-34-1o-movimento-parte-do-violino",
    "violino-rieding-concerto-em-sol-maior-op-34-3o-movimento-parte-do-violino",
    "piano-liapunov-sonata-para-piano-em-fa-menor-op-27",
    "piano-rachmaninoff-estudo-quadro-em-sol-menor-op-33-no-8",
    "violino-bach-partita-para-violino-solo-no-2-em-re-menor-bwv-1004-com-a-ch",
    "piano-schubert-serenata-standchen-transcricao-de-liszt"
  ],

  // Peças trocadas por uma versão completa. O link antigo abre a nova. A antiga não aparece mais na lista.
  trocadas: {
    "piano-attwood-sonatina-em-sol-maior": "piano-attwood-sonatina-em-sol-maior-completa",
    "piano-chopin-preludio-em-mi-bemol-maior-op-28-no-19": "piano-chopin-preludio-em-mi-bemol-maior-op-28-no-19-mutopia",
    "piano-beethoven-sinfonia-no-5-op-67-3o-movimento-transcricao-de-liszt": "piano-beethoven-sinfonia-no-5-op-67-3o-movimento-completo-transcricao-de-liszt",
    "piano-beethoven-sinfonia-no-5-op-67-4o-movimento-versao-para-piano": "piano-beethoven-sinfonia-no-5-op-67-4o-movimento-completo-transcricao-de-liszt"
  },

  // Endereço usado no botão "Copiar link". Vazio usa o endereço desta própria página.
  enderecoPublico: "https://tocapartitura.blogspot.com/",

  // Apoiar o site. Com pixCopiaECola e link vazios, o botão não aparece.
  // O código Pix é mostrado exatamente como está aqui. O link só vale se começar com https.
  apoio: {
    pixCopiaECola: "00020126360014br.gov.bcb.pix0114587809370001075204000053039865802BR5916Fabio A Fig...do6012ITAPETININGA62070503***6304D969",
    nomeRecebedor: "Fabio A Fig...do",
    link: ""
  },

  // Cartões de "Você também pode gostar", no fim da lista. O endereço precisa começar com https.
  // Para pôr outro, copie o bloco entre chaves e separe com vírgula. Com [] nada aparece.
  recomendados: [
    { titulo: "Bíblia de todo dia", texto: "Um devocional por dia.", botao: "Ler o blog", endereco: "https://bibliadetododia.blogspot.com" }
  ],

  // Banco que guarda o número de visitas. Vazio ("") desliga o contador.
  contador: "https://partitura-livre-chat-default-rtdb.firebaseio.com",

  // Chat ao vivo. Sem apiKey ou databaseURL, o botão do chat não aparece.
  // Estes dados são públicos por natureza. Quem protege o banco são as regras, em chat/regras.json.
  // As palavras trocadas por *** ficam em chat/palavras.js.
  chat: {
    loginDono: true,  // true liga a página dono.html, depois que a entrada com Google estiver ativada
    firebase: {
      apiKey: "AIzaSyAz1eZYO59imy5J2PiDZWQc-_WK_-iN_5A",
      authDomain: "partitura-livre-chat.firebaseapp.com",
      databaseURL: "https://partitura-livre-chat-default-rtdb.firebaseio.com",
      projectId: "partitura-livre-chat",
      messagingSenderId: "984549322089",
      appId: "1:984549322089:web:8b0d0cbd17df19cb7c61f8"
    }
  },

  // Sons, escolhidos pelo dono do site. O número é o programa de som dentro do arquivo.
  sons: {
    0: "sons/piano-a.sf3",
    40: "sons/violino-c.sf3",   // Violino 1
    110: "sons/violino-b.sf3",  // Violino 2
    24: "sons/violao-a.sf3"
  }
};
