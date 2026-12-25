/* Palavras que o chat troca por ***. Este é o único arquivo para mexer na lista.

   Uma por linha, sem acento e em letra minúscula. O filtro já reconhece sozinho acento, maiúscula,
   letra repetida, espaço ou ponto entre as letras, número no lugar de letra e o plural com s.

     palavra       só a palavra inteira. "cu" não mexe em Cuca nem em curto.
     comeco*       tudo o que começa assim.
     *meio*        em qualquer lugar, mesmo dentro de outra palavra. Use só com pedaços bem claros.
     a/b c         frase. A barra separa opções, então isto pega "a c" e "b c".

   Palavras com sentido comum (pinto, rola, pau, veado, corno inglês) só entram em frases. */
export const PROIBIDAS = `
puta
putas
puto
putinh*
putona
putari*
putao
fdp
fdps
filhodaputa
filho/filha da/duma/de puta/quenga/egua
pqp
ptqp
puta que pariu
vsf
vsfd
vtnc
vtmnc
tnc
tmnc
porra
porran*
merda
merdinha
merdao
bosta
bostinha
cu
cuzao
cuzoes
cuzinho
cuzona
*arrombad*
*caralh*
karalh*
caralio
karalio
crlh
krlh
krl
kct
*bucet*
*bocet*
xoxot*
xota
xotinha
xerec*
*piroc*
*foder*
fod*
fude*
fudi*
*punhet*
siririca
boquet*
boqueteir*
minha/sua/tua/chupa/chupar/chupe pica/rola
pica/rola dura
chupa/chupar/chupe meu/seu/o/um pau/pinto
vai/vou te/lhe estuprar
escroto
escrota
vadia
vagabunda
quenga
biscate
piranhuda
seu/sua/e/foi/um/uma/que corno/corna
corno manso
corn* chifrud*
retardad*
debil mental
mongoloid*
gorda/gordo nojenta/nojento/imunda/imundo/escrota/escroto
vai/va/quero/melhor se matar
se mata logo

viado
viadinh*
viadao
viadag*
seu/sua/e/um/que/bando veado/veados
bando de veado/veados/viados/bichas
bicha
bichona
bixa
bixona
boiol*
baitol*
sapatao
sapatona
sapata nojenta
traveco
morte aos/as/a gays/gay/judeus/negros/pretos/muculmanos/crentes/macumbeiros/travestis/lesbicas

seu/sua/seus/suas/esse/essa/que/parece/pareces/bando macaco/macaca/macacos/macacas
bando de macaco/macacos/pretos/crioulos
cara de macaco/macaca
macaco/macaca/preto/preta/negro/negra/pretos/negros/crioulo/crioula/criolo/criola/judeu/judia/judeus/crente/crentes/macumbeiro/macumbeira/macumbeiros/muculmano/catolico/ateu/gay/gays/indio/india/nordestino/nordestina/baiano/baiana/paraiba fedido/fedida/fedidos/sujo/suja/sujos/imundo/imunda/imundos/nojento/nojenta/nojentos/safado/safada/safados/porco/porca/porcos/vagabundo/vagabundos/desgracado/desgracada/burro/burra/fedorento/fedorenta
macaco preto
volta/volte/vai/vao para/pra/a sua/a/o senzala/jaula/zoologico
volta/volte/vai/vao para/pra senzala/jaula
lugar de preto/negro/pretos/negros e/eh na/no senzala/jaula/cozinha
raca inferior/imunda
preto/negro/pretos/negros quando nao caga
heil hitler
sieg heil
hitler estava/tava certo

mierda
maricon
cabron
hijo de puta
*fuck*
shit
bullshit
bitch
bitches
cunt
asshole
whore
slut
motherfuck*
nigger
nigga
faggot
`;

// Nunca são trocadas, mesmo que contenham algo da lista de cima.
export const PERMITIDAS = `
enviado
enviados
desviado
desviados
extraviado
extraviados
inviado
buquet
`;
