/**
 * 字节钉子的期望值（open-items L27，主题 D 批 7 的 C0）：`demand-event-sourcing-byte-pins.fixture.ts` 的两段历程
 * 在批 7 之前的代码（`a252dc03`）上经今天的路径写出的东西。每一步一条提交：命令类型与 `commandDigest`，各事件的
 * 持久化封装的字节摘要与 `resultingStateDigest`，提交记录、内存状态与快照文档的字节摘要。
 *
 * 第三段历程 `judgment-facts` 是 1.4.8 批 1 新加的：评审决定带着那一批的可选成员（检查上的 `anchorIds` 与
 * `establishedBy`、`waitingOn`、续接依据里的 `userAnswer`、`delegatedItems`），它的值取自加入这些成员的那
 * 一批代码。前两段历程的每一项都没有动——那就是"不带这些成员的决定写出的字节不变"的证明。
 *
 * 第四段历程 `contract-replacement` 是 1.4.11 批 B4 新加的：三种新的持久化形状（`escalate{harness-defect}` 的
 * 决定、`test-harness-defect` / `test-contract-replaced` 两个阶段与合同替换的待复测、`contract-replacement`
 * 谱系的任务包），值取自加入它们的那一批代码；前三段一项都没有动。
 *
 * 这张表不随代码改动而更新（见同名测试的文件头）。
 */

export interface PinnedDemandEvent {
  readonly eventType: string;
  readonly sha256: string;
  readonly resultingStateDigest: string;
}

export interface PinnedDemandEventStreamCommit {
  readonly commandType: string;
  readonly commandDigest: string;
  readonly events: readonly PinnedDemandEvent[];
  readonly commitSha256: string;
  readonly stateSha256: string;
  readonly snapshotSha256: string;
}

export const DEMAND_EVENT_SOURCING_BYTE_PINS: Readonly<
  Record<string, PinnedDemandEventStreamCommit>
> = {
  "real-environment/publish": {
    commandType: "publication.publish-demand",
    commandDigest: "sha256:8833a6ce27af5ed1e8881ad2ee900e715247130df8bc95ad38f7eb48fdc1b25d",
    events: [
      {
        eventType: "publication.demand-published",
        sha256: "sha256:8f3454a21be745968877bb29edc0001c9b25c4df137db96286364b54dda089b4",
        resultingStateDigest:
          "sha256:6d6037307a2ef07c56fa18e14f2b1887fd66143fed419c913a8c24a51f32e535",
      },
    ],
    commitSha256: "sha256:1b8e4d5a180363184be1d680fe341ea610030c2e107019594bc717f257860180",
    stateSha256: "sha256:0bafdc0a2b27a7ef11f2bfad279faf8454e9da5d52267ff4c0c773d2388d0d60",
    snapshotSha256: "sha256:85b952e4bf261666dd783ad94c6826b347b7482bda8d2bd354083f519500ba14",
  },
  "real-environment/plan-implementation": {
    commandType: "tasking.plan-target-task",
    commandDigest: "sha256:977749757a99e85af67435ba2beb374882574037ee894c23e1f060630c01cdee",
    events: [
      {
        eventType: "tasking.target-task-planned",
        sha256: "sha256:76cabc2a2f104c827ea989ac03bdb8c1cae4718e42855fb46f055faa73535509",
        resultingStateDigest:
          "sha256:3014da70e195e99053c9241260db98402e3aa5f6b265604d75700905207bd1ce",
      },
    ],
    commitSha256: "sha256:4bf209b467d22c622c96206cf9bfbe99e92f7600632c33ece4cc38306a64660c",
    stateSha256: "sha256:7f387f9999e3061bdc8bc94983ab2c833aa46f14d1eb86c52625ed5f644fc303",
    snapshotSha256: "sha256:e21b8899331bda8862190891ad9df45dec659f8f487bcd37d132be1f729e0b5a",
  },
  "real-environment/prepare-implementation": {
    commandType: "delivery.prepare-delivery",
    commandDigest: "sha256:96ac80194202a5c3982530bd0dc170da0d697b46b7b5921a141992e6b9ef42d4",
    events: [
      {
        eventType: "delivery.delivery-prepared",
        sha256: "sha256:13e6d1c759a6d757c19a7e478ebe69d545e8d6d4409dbace4586e7a85e6ae8de",
        resultingStateDigest:
          "sha256:86f24a85d9fb04994c394ad1248a7731db4dba56d68f0b30944155d8bb920432",
      },
    ],
    commitSha256: "sha256:a22575569454d0d64aff8446d509d92a37e6ac14b75c7386de577e076b96aeee",
    stateSha256: "sha256:5bc90fc5fca24cbac6859a1bd465ad0aba81d2a2b15bd2bab7b2f9f2d2b48f7e",
    snapshotSha256: "sha256:2fd57ca743a7446de498c4ccb4bc1046e007dee456c81ba4dd34f6fa82cf6eea",
  },
  "real-environment/outcome-rejected-before-send": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:03e10a6403fbebae376ed828f9f7cc45d4e1a259a8caf24ce668ae6e04a3bbb1",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:217980521713f75f5328294c7ff30c4b004e0940d3566cad004fa2288aa50f2e",
        resultingStateDigest:
          "sha256:7dc053cf8c9553f17a5b2cd4f8402180155fb2e121f1ac1eb7d772fbc85fcf93",
      },
    ],
    commitSha256: "sha256:7faac1d8d7a2256d4b20f327799e5c9cff04dfc455ac51001b3a046e2d69ba8e",
    stateSha256: "sha256:9ccab9948a33d7ff5d03696718021a2eca2ac45e9a55da2ea8c848bdbafc9aec",
    snapshotSha256: "sha256:e0ad7c2c1a536bd171a286643a9b2d1657f202e1a1d99f96122266e09e37ca46",
  },
  "real-environment/rearm-delivery": {
    commandType: "delivery.rearm-delivery",
    commandDigest: "sha256:4023d52c7a4fa1de14aae4f5bf1d4f00897ae9554e7a1122bd8465b1e3839e60",
    events: [
      {
        eventType: "delivery.delivery-rearmed",
        sha256: "sha256:1783f78eb497468e0c0c37626adc2bea565c0f2361661deb02bbc2214785940b",
        resultingStateDigest:
          "sha256:409679bf9520d62a55490ca880b523aa4b23121a4df0da3dcf6f83e1a65b8a1d",
      },
    ],
    commitSha256: "sha256:c80bb715b621bc3ca537825563fae1d7b1986a6d2e71bafc02a79d70c179d80e",
    stateSha256: "sha256:8fa9bcd9ca4ecaf9faa46a12924be83f1d3d172bdcf72baec113d0c45202d23d",
    snapshotSha256: "sha256:618fd930caed6c8cbcd7a83ee1648ab6bfe9cd24c22ddce369819e83df7fcdd3",
  },
  "real-environment/outcome-accepted": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:50cf9eb3723eaaa69de504603bcb0f63a9c312f82f771ccf9d9025b9f16b11c8",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:723ada7aa195f1b433312e6461a2a976c5a8513b3b4a3c0534c26391e8407f16",
        resultingStateDigest:
          "sha256:7af1660c3861e4431fd3a5d95b45b4eeb6a1ce1c651e0892a72f8363a357a935",
      },
    ],
    commitSha256: "sha256:75feb4d35cd79effd9ffd15dbf92ea3c1714b8e02cb4f197ac672bcfb3c2bcb1",
    stateSha256: "sha256:6163e8607e4db5b90f8cb78ee628f43591f55805c1bbfbe5379b7c63c5e3b303",
    snapshotSha256: "sha256:a9ae5fe3842fd8606906b0cc566666361def6e0cdf090ee16a81d6ed4084aa43",
  },
  "real-environment/record-result-with-session-prompts": {
    commandType: "result.record-target-result",
    commandDigest: "sha256:82187f241fe7a1edfd4160922fec518a00302b2bd3a71073bd92ed3f12b1e751",
    events: [
      {
        eventType: "result.target-result-recorded",
        sha256: "sha256:586da6d19c50a1bcf4243a09ef622c7b1acbdf8c94a544e89b45d4dd4d7a281c",
        resultingStateDigest:
          "sha256:e799c6e9c2aedb5eb6ac245617ca466bac3f6cb48cffd6ce104a1fd4698b0523",
      },
    ],
    commitSha256: "sha256:c5de2c9b1ac8139a7c5f79364b2c2d2a5a05d38ee36950b3c33065341618af2d",
    stateSha256: "sha256:1049469103ee53ac297bda45535da5e64bcab431d2a42fcce48239dbea32f093",
    snapshotSha256: "sha256:ba295585d6a617d2b05463efffd4862fba1d38194ed5c29b49b20a1ef76a4d1a",
  },
  "real-environment/reissue-callback": {
    commandType: "result.reissue-callback",
    commandDigest: "sha256:1063a104111756c06568299f4c5aa0f8a0f0f07212e6db9b88fb4f0137796b62",
    events: [
      {
        eventType: "result.callback-reissued",
        sha256: "sha256:21092a53a538931263613399828af0ffbeb8de9877a09a54811f125d5693ec28",
        resultingStateDigest:
          "sha256:5b982a01bc80c873312b7375e5e822c0edebd46a2c8665aed32de2b2131bf3f1",
      },
    ],
    commitSha256: "sha256:54e76125482ad7101bfce08f2a2a3401df1356c98d1e31151c99fb330198d578",
    stateSha256: "sha256:f866ee8817220499ff208b06911eb0667adce4476bc415335b2f2c475a3b9cb1",
    snapshotSha256: "sha256:ec6bc141e13100ea7df567668ae8656cb66f8bb256a396b90752bcdc22b8679d",
  },
  "real-environment/decide-rework": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:ed7eb42b825ea6772cb2b888119b7649225d9b375ee3999068262ea8bec3f8fe",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:ad62934db0d748e692e6f3908698b4470488eef09b41caa0dcff8d2b852908e4",
        resultingStateDigest:
          "sha256:8b4b83378a6bf52a7c45049702fa3e9ef5e016e065597bb6eb5d3afa3f3936af",
      },
    ],
    commitSha256: "sha256:baf902b584e7f92321333d34930635d50e02291609f0fe83dd8777aa241bb751",
    stateSha256: "sha256:d96198ad4070ca600af96aa279fa63c562ad6ef4d78e33055b29f16d38a991eb",
    snapshotSha256: "sha256:60fa88b3556aed0bc44d1dd62221fed81cc8f378ef419dd1f8361e03be4b15da",
  },
  "real-environment/prepare-rework": {
    commandType: "delivery.prepare-delivery",
    commandDigest: "sha256:fbb051b1348ae8bcabf75d01f9049121456885cd33049bb36665cc8d1d8a6db9",
    events: [
      {
        eventType: "delivery.delivery-prepared",
        sha256: "sha256:b9185580318c2d5d2542079b2698a61e6eb0d8e1e210196d6b5253459f59b9ee",
        resultingStateDigest:
          "sha256:3399cadeef9233a3811b6aafca2e255b5345a804e47af17ec7f90cde0a2b637e",
      },
    ],
    commitSha256: "sha256:ff532c3510ffd67317cce0b07cd3ee561b09c0ce1b08a26ddb8104a9e5943cc2",
    stateSha256: "sha256:fdea777f78b8460eb0a04066e9b0e7c78ebd78cf6454c6aa856c27607c04245b",
    snapshotSha256: "sha256:c57bfc25c92579c1e1979ea5bf96127b7ed22ed64ff175731a6a6799db7d1ee5",
  },
  "real-environment/outcome-rework": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:90a87da62c4e018eca0ec0a67aa5f2f9dadc9a56ee42ab39f407b024a787f56e",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:5a9f1fd5861bd22d2c5dd8e2ba8d091739044a895adf5bf71d19394b8f5e8ac5",
        resultingStateDigest:
          "sha256:7aa3af27bc8bf4755bd9f676fb099ec8089c6d3106890d1394d60ca1772317f4",
      },
    ],
    commitSha256: "sha256:bd1c3d96916c206fb429f6e299c4c98e8022cef5443b1b4308c44712d9bd3569",
    stateSha256: "sha256:99364f3955aae660252fa8a4573c47b9f6834667b07556ada5f5a5f7c0b33dc2",
    snapshotSha256: "sha256:f4aef0754e728fcecf2192935fcfeff302a3742e35e5416f66ccd7cd714980c3",
  },
  "real-environment/record-result-plain": {
    commandType: "result.record-target-result",
    commandDigest: "sha256:8b6c77e57d11d5cfb16adbeebe5e6a5fd180eb8b899d593e14270e64d51616f3",
    events: [
      {
        eventType: "result.target-result-recorded",
        sha256: "sha256:66ff16d32a97d84b01a26e3886ce56b841793eb003b28c0ea931121804246313",
        resultingStateDigest:
          "sha256:03392d10f05fe000c414bb055c7d65a22054c412f04c67e050b3a89e71e707e1",
      },
    ],
    commitSha256: "sha256:e769814988a050fc6aed7ce5671cd8261797218c12c4690072cb36b4313c86e1",
    stateSha256: "sha256:3a9ab34b4e148235b1201cd86f24aa0191c9242fdfddda6e8f5c4d0ade5a2ced",
    snapshotSha256: "sha256:3a5b60c6a3d3672c8f739a1535134853cafe02e56a523570c05b77a252c45be0",
  },
  "real-environment/decide-escalate": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:3ecce9065faf048f724589bcefd8a084a1b7b69c1162263f024df00c1ca0f7f6",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:e001b8e9011e5d13a37faec4b6955ba9c4b350b3ca5e1e87b492273d9463dcf3",
        resultingStateDigest:
          "sha256:d6a35ef3e999e4c9338368a57268f805e06a85f4fd3857ac03f00e627381f37a",
      },
      {
        eventType: "lifecycle.demand-escalated",
        sha256: "sha256:1143827a70e5d0274d261bb7a7e1a009e7f49717616866d653dad7e60223cb00",
        resultingStateDigest:
          "sha256:ddee32f9902e9daa819d07136d2a65fd733751d4c35de9b0b3fefe15249733fb",
      },
    ],
    commitSha256: "sha256:65ca3d6555dc4933a903e31b41de58a6478f0c61214fa22cf7d1d3ba358ef4b0",
    stateSha256: "sha256:50166699c2d9ee1e8d495dfe57ed8952ef302a1a6db5f7421cf6c3b121839514",
    snapshotSha256: "sha256:985ef156d8c7244bfa058fc66444aa39855bda1f225483bd89210844d0401c34",
  },
  "real-environment/record-decision-with-chosen-option": {
    commandType: "lifecycle.record-decision",
    commandDigest: "sha256:d89f0fbb893ebac71937ef7611c8d369dc90c224867f659236d8ef7bcf03e681",
    events: [
      {
        eventType: "lifecycle.decision-recorded",
        sha256: "sha256:ee0d013b21a18851357550776ffdc4440010dcddea4bc65ad4a0f8e7b8dc682a",
        resultingStateDigest:
          "sha256:d6a35ef3e999e4c9338368a57268f805e06a85f4fd3857ac03f00e627381f37a",
      },
    ],
    commitSha256: "sha256:877265fd92911beddc3c8519f23fa9c4a5f73ebe5526bf2dfb16a0ba61ee1d7d",
    stateSha256: "sha256:76dd11254ec9ea32e7309c8688850c9a5bd78a44078c8e5c353fe71ad1a9a8f5",
    snapshotSha256: "sha256:a371957cef248d3a19711e488c63337bc0488a10b9a5ef126b868c754bd50c93",
  },
  "real-environment/decide-accept-after-decision": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:2869137000974b71a568d4eb41bd43aadbaeff5a88796c5bb9d49f537822ba6f",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:26e90491bb03aee23bb9a8eb27fa9830a709af0a236f3533dea45068a416565f",
        resultingStateDigest:
          "sha256:1a8d79c9fe6b42bffad2c2a8a0640720bb2ddb86db8adb0906e8eb7b00a0b2ea",
      },
    ],
    commitSha256: "sha256:7312b377631be1286c034182b7eeeb1f8fc939d7f8ab30376349574cea6371e8",
    stateSha256: "sha256:2b4c3f7a0598470c2f6748b97c24b8995f4ebc74ab11f55d891a7994c25bf2d9",
    snapshotSha256: "sha256:061e9178df0b62694128b31052c9084b28db74e52f05fdcdaf40a24f1f08d28d",
  },
  "real-environment/record-managed-evidence": {
    commandType: "evidence.record-managed-evidence",
    commandDigest: "sha256:874fd4bfd3957e7f43ccab578888305e05a51c034e29064332578ed9b6e46401",
    events: [
      {
        eventType: "evidence.managed-evidence-recorded",
        sha256: "sha256:b5468f377907e03d81b710a36bd35453f8cadf6c11e3f279b30f283f290159c1",
        resultingStateDigest:
          "sha256:d5ee012c792c54badeea8bfef511336f66e6fdb3ed509aea909d771f135fbbe7",
      },
    ],
    commitSha256: "sha256:9418d612c752270d382d7bf538d95fee41c57e36882e316d852b63df16fcc7e9",
    stateSha256: "sha256:6e16253f1669700595a375354e6b8c07c7f1e2ccad76b22b405ac2860bb38530",
    snapshotSha256: "sha256:bfa2cea3df785ed8620b75a0c6d78d493fcb601f8963650978679b2b1b69caf1",
  },
  "real-environment/plan-test": {
    commandType: "tasking.plan-target-task",
    commandDigest: "sha256:ab1ad0c2ec246695bd6477769b30bbde2d83de1f44ba77723f96f5df8c44c12b",
    events: [
      {
        eventType: "tasking.target-task-planned",
        sha256: "sha256:335216d7a6cb2a117a79cbc0d710b92217b22df53394d25cd473f53c46f9c895",
        resultingStateDigest:
          "sha256:61b3eec4fdae9dd910683716f9ed37d55267fa11dd8188eb8081bf18fe40b862",
      },
    ],
    commitSha256: "sha256:e285ea45784f049614d5032fc6d81281406178c36a70427dbc46043f50dd773c",
    stateSha256: "sha256:968eb3064b2ab2f4f4eb419248961246ed097c20bdcb291e7ac836692b2f1d6b",
    snapshotSha256: "sha256:40a7da45066720e6d45907afc9912925656287f25a002e6696182ea780c0e964",
  },
  "real-environment/prepare-test": {
    commandType: "delivery.prepare-delivery",
    commandDigest: "sha256:dfe6bad61562c7ec6c2b7d73e04fc5d7c0051088c4b46ef45bcb630411fc0bec",
    events: [
      {
        eventType: "delivery.delivery-prepared",
        sha256: "sha256:17e9cdcc7b2d032df46347c03df17b58c94d2d178d7600ffa266fd2ea830e902",
        resultingStateDigest:
          "sha256:7e3bc702997bdc3269fe37a2b82cfee6335c5969d182e85a7ba4a52f9da400c9",
      },
    ],
    commitSha256: "sha256:1c70b1131e3f12f6036d52f02049c34bce61e0a49c57c42b1aadec9e1935e7ac",
    stateSha256: "sha256:a3adf14c904b6e55c32287493773c832b4dc501d8cf0e1af77afa8a06c2fb914",
    snapshotSha256: "sha256:fd8c90d7fbf85a2d285bd4cf5896c230ee31bbaec21f2c5e2a9da45af04b8415",
  },
  "real-environment/outcome-test": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:87ca66835aa840be9f8410fc0eb092f7e754b0c05a14c1f5263045d91cfaf682",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:7f0ea14e026c510c62c5c9afa766f177f7388f053a301d5e599ead675ec75cbf",
        resultingStateDigest:
          "sha256:bc408ab776ed4d1c04cd7fddf1607a92310d9376510adcdf310b839c9b7405f2",
      },
    ],
    commitSha256: "sha256:8819e0d1d5fcdb69b0dbc40c9eb0a10a25b2e56d7da8121fb22a3cda84863903",
    stateSha256: "sha256:ba17102c05a3996983d336c99ff3ed9c9028933ba789b3ae57d29a0ce1c613c6",
    snapshotSha256: "sha256:f6890646f90aa06ccbfc00c064f85d89353b7e5b8711d38f7004500d008fc78c",
  },
  "real-environment/record-test-result-product-defect": {
    commandType: "result.record-target-result",
    commandDigest: "sha256:c0582c3a4510f8a398076b329af10ec5b4acef34ebe6e10103c3c0f2d5de6b8d",
    events: [
      {
        eventType: "result.target-result-recorded",
        sha256: "sha256:d0a85da19c8970b78b62209205799fa77d3fad52df381f56c6acb50f7c8b3aef",
        resultingStateDigest:
          "sha256:bcbe2d1db0e3934ed0889cee697f0c4a0b246237be1b13f39fcdfcb821d91d4a",
      },
    ],
    commitSha256: "sha256:aa116e5ce696abdd61802a1f12363447bb84a19299537890fce9ee583501d529",
    stateSha256: "sha256:884482f63f32556e0dc957458d96a5cd01b24277904b72d7f52603d986f119a3",
    snapshotSha256: "sha256:bf7072b89b502309617682aa337d7b6c04106b97eb3339f76b0477150dc431f0",
  },
  "real-environment/decide-test-product-defect-with-authorization": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:782628ff3bc09b0d5d5def16130d2b30c1ff01359c66b41d4f951fb79dc1b76e",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:3dd0d1d5549494e9b30ecaedbfe5608c618620ff9e27305a27d1ebdd0c7ef24e",
        resultingStateDigest:
          "sha256:0309024b95301ed2395e6807f58d9afe311c5b03874ac72398bb64593a154a92",
      },
      {
        eventType: "review.product-defect-remediation-authorized",
        sha256: "sha256:53a96ed614c7886250f3959a6b1e1b83015a2bde808f956561713637ac51220d",
        resultingStateDigest:
          "sha256:b7a2e4d5a2b83f18ce90dab1d40f0df42848612d92fb2d0e3d76d3a56757edd2",
      },
    ],
    commitSha256: "sha256:3ca9a10f2fb4bd84845e849075dca792b4297255159f992de2d5dc534e0780c8",
    stateSha256: "sha256:57d997a2e32c772cd4afb5d582112d52e47d6e47557c443f26f591493220cd99",
    snapshotSha256: "sha256:4b50a1539c38a7d98829b55aae7663ddd52b6c3b9e91136eb19946d1b3203736",
  },
  "real-environment/prepare-product-defect-remediation": {
    commandType: "delivery.prepare-delivery",
    commandDigest: "sha256:cf666ed55da6abbae1a2bee16ee150665fd6febe1a52ce1474643b2f4aff6053",
    events: [
      {
        eventType: "delivery.delivery-prepared",
        sha256: "sha256:d1fb0587f6c165a8d0f82ea3674574cd9581a645d06429f43520da04b88feff2",
        resultingStateDigest:
          "sha256:cf970b7764b067b57621425f3562fff51dccc0ec66954d82e38dd88c521ee9fe",
      },
    ],
    commitSha256: "sha256:3d2db84edc28d838eb51836f818b059c6c0e933c977626b5d81626278f2b8ec3",
    stateSha256: "sha256:5127712264a341773f13e99a674907441ab5277615df1d44559f44375e465a27",
    snapshotSha256: "sha256:0ea350762d6a84e7fe4479e50c190cd5e942c093e92b01ac4344a4c8e3754c52",
  },
  "real-environment/outcome-remediation": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:cc56ffa2783cb1d439b1db6476971813c00d0794af2af96d8c98826215afee24",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:a29af097d68946a5b1f0b9d8ac99e2143bc1a60878c1473e3d4a787b9d67f9e2",
        resultingStateDigest:
          "sha256:5b54851016dd6f919a670abb517b277c4414325a574b3b186ec7179c365804ce",
      },
    ],
    commitSha256: "sha256:2473ab469201d70fa93d6e6864b0d4d869def67c4d57c24e403a5aa2e3e37145",
    stateSha256: "sha256:d35672f497f3875a32ebf8314b5a53763883193113886f6dd306ffbb3a0b1f9b",
    snapshotSha256: "sha256:ef5398293ef68611692fcc76b093a01a93b9329e521f1c4b6d5afb7fc32c7b64",
  },
  "real-environment/record-remediation-result-unobserved": {
    commandType: "result.record-target-result",
    commandDigest: "sha256:d2c60803f9c4378adb0004c2976bbd88666e4823dda09dbb75a393a69c03ccdd",
    events: [
      {
        eventType: "result.target-result-recorded",
        sha256: "sha256:c8ebb4aaa250a6026a3653c37e99eac031e8eb959698d7eae31e9aa6eb870575",
        resultingStateDigest:
          "sha256:a7037fff455a1a5edc34edeb58af02fd0539a47da5268cd6c67dfa2fe17bc19f",
      },
    ],
    commitSha256: "sha256:4d38202f6994b878f52f54fa2ec9819faffd6d00975d1f9fbe7de5949692c00f",
    stateSha256: "sha256:cfec06c5bdd13df9e94c9969eefe0020c6fb80cb65806aa3d94593a137dc7758",
    snapshotSha256: "sha256:79828147295b1c6ba9dddc790e4cd5c2e4bbc635ff3a5e7ce555f567979c353a",
  },
  "real-environment/decide-accept-remediation": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:9745d48390738f5fc4d2266c763cd8b5c7fd80b376ab74ea6aa89bdc3a8f1d78",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:cbd91669ae6abffdba167d8137ddd9ec07c0a1a5f95b473922105ebb083f6d17",
        resultingStateDigest:
          "sha256:cc1d4d4aa26e45b4ae3e5f05d321ca0b0a342051a66f45d7fde004315fd18d53",
      },
    ],
    commitSha256: "sha256:8f14e9f176a687fc1299ba102dc317ab32e5a0785b19f7479323bff8d50b5e85",
    stateSha256: "sha256:11ed3616c455fdaf23de228605340b64bca8ca4406e0133a062724305cbc8891",
    snapshotSha256: "sha256:4190ee799b942d5d93f922e5a6e98274662a29844c0c4f38dfa7d2c013f3e7c2",
  },
  "real-environment/plan-retest": {
    commandType: "tasking.plan-target-task",
    commandDigest: "sha256:af27d783e67283bc6e584011084902ead33cf2f0d658542fb336d1c83db532a4",
    events: [
      {
        eventType: "tasking.target-task-planned",
        sha256: "sha256:c791f3c2c94d52d613594138c575f6babac14f5d9b8a24d62aa4815e6e9e0777",
        resultingStateDigest:
          "sha256:5617280020a9bef0faa4aaad2cb1543c66a167e24b17bf82a43c82a92b4da4c3",
      },
    ],
    commitSha256: "sha256:4bc19db3c22e4b1c9ff6a2024b1bac8cec37c42f9c8cdc9262379f4ef45154f1",
    stateSha256: "sha256:fd0acafe795d4cea327b593b8f48b6bfa57b1ecbf501e947f6757502ec49d10f",
    snapshotSha256: "sha256:9e7103f9ace7f8dab2db11516c2ee64a7955f752a24df2d539267afe6e27fc23",
  },
  "real-environment/prepare-retest": {
    commandType: "delivery.prepare-delivery",
    commandDigest: "sha256:98d73d99df539a749f348fd1b16e286e3f5e4fc0b5694caa9676abc045e1937e",
    events: [
      {
        eventType: "delivery.delivery-prepared",
        sha256: "sha256:9e92aaddfee7557ed3eca87fe8ebb6f4586a9819f3030a52706b0726fb5ca45f",
        resultingStateDigest:
          "sha256:d4fc81d37af541ba482ec45b932f0cb52676d4cfd31583528ccd9af790d04ec1",
      },
    ],
    commitSha256: "sha256:9c10d3c88b3debb823e267b5fd22fee91f292bfd1a92af90d80e824ffa0480a9",
    stateSha256: "sha256:a3cc69d0e8bc450989933d2cb5fe7b475098cf6536a43b1fe71a522527752523",
    snapshotSha256: "sha256:066f6e63942fc9f026c0e09633f3df4952b4161c1a5d2523d4f415d8203b4f50",
  },
  "real-environment/outcome-retest": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:d17e094aef213f5e194239cb01e1c3cf2a23c3dd1615366a5e2d5df90d93ffbc",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:bf78b14607746d085dcc8099e4681ee9d983356954ce4184e0363745b801ac83",
        resultingStateDigest:
          "sha256:ce8a755c8135ae6ce6244000a9194ade8cc7a82f8d0346d0c1bec50fe8c16b5d",
      },
    ],
    commitSha256: "sha256:f2ae3ae30a729dcdb0a32ebdad200e95a404d5467ab2897399d16320f502b0fa",
    stateSha256: "sha256:076d5ead96509ed1a2f824c196d66b1a9dd7ccaff6df378d2d6885d0ee03ccac",
    snapshotSha256: "sha256:a2a1cd47b5b886a37053fc9583fd7d1dce27eedd8ffd21eb58edd745b7e542dc",
  },
  "real-environment/record-retest-result-pass": {
    commandType: "result.record-target-result",
    commandDigest: "sha256:c6bd161deffae819b6dcc2b27a4b205812790cd1a9a6dce806642b79ee36e2b1",
    events: [
      {
        eventType: "result.target-result-recorded",
        sha256: "sha256:f4de3b152eca6bf0e631fc8a72e3a56ff46c4cce0746fa4ae7844e5654d2b0ad",
        resultingStateDigest:
          "sha256:03390f2177a215e1318e5f8bdcfd879660c9b789f3883ac7c37c0515aea74758",
      },
    ],
    commitSha256: "sha256:0832bc745577969bdf2ef4f46a14bb98518f554bcdf6512c1de573997a018282",
    stateSha256: "sha256:20384302fef70ac677adefd363e9c47784fedc88fa797fa919716b98184deb20",
    snapshotSha256: "sha256:940a133d35b765cc23d591cb4e1ac046bf7524b262a7e44078ad5c4dd220a8fa",
  },
  "real-environment/decide-test-needs-decision": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:eb3c3d44a97d95a75dac9454bf7de373998c0d4a755b183b0393eb30e3a1ba91",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:79d9b5a73246c5778c0b6b8acdcb330e52f3f4da8f369656ac1ecddc2f117153",
        resultingStateDigest:
          "sha256:b0a09433d94a9d80a3fef5a37a5856bc204af52db3a102bcc305b365598ddb47",
      },
      {
        eventType: "lifecycle.demand-escalated",
        sha256: "sha256:3dcf6286c9f0abce9beb6f24abdbfe6a078a3b1260623728d4398620509e1447",
        resultingStateDigest:
          "sha256:46e9241ab6ff9441fc31792da47e93587c7cf49c800226a8d05e6fdab072a0b1",
      },
    ],
    commitSha256: "sha256:09731d2b55d774b942369087556f7eb7da8ce74a119ae62152e7709341ff5dac",
    stateSha256: "sha256:7f2a9bd61d3b2573081bb17ba576f1c1e4a64260c71e7261580a6cbd837d89c8",
    snapshotSha256: "sha256:3b2ab2bfd3b1d3317fc03b2e6350c8137e1d40b74ce67922d3f42ae563a64203",
  },
  "real-environment/record-decision-without-chosen-option": {
    commandType: "lifecycle.record-decision",
    commandDigest: "sha256:8e87c8c6a823afceb5f70aee99b52b86303b10de9209f5d08a9831c6f68bf854",
    events: [
      {
        eventType: "lifecycle.decision-recorded",
        sha256: "sha256:9d4f60b3f0d5dc1a9699906ea81ba02f004fe715a393475b50f2b0021ad9ac06",
        resultingStateDigest:
          "sha256:b0a09433d94a9d80a3fef5a37a5856bc204af52db3a102bcc305b365598ddb47",
      },
    ],
    commitSha256: "sha256:940d71ebbba1313fea02c19b5bfe46775a0440097c7b74c4e155ffdd501a9494",
    stateSha256: "sha256:fef199b6c461417eb52cf8c911a77b67848a6da6613b0ced52a998c1e3c51288",
    snapshotSha256: "sha256:d703d5f561aec2759c583b02b273bebe849fee5ab6a847b3d331328727697721",
  },
  "real-environment/decide-test-accept-after-decision": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:d4e5bc3bdbbb8d4cde8be172275f69b718020d1fa8cf2f015710b07fc3c9d06c",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:6bd29da007fd1f8c30ac25f2e3873a0a7d34530725ee26852180ae7059795cb6",
        resultingStateDigest:
          "sha256:c0e4841e656ecf50db1ac8df6e581752c0fe040689679b5f400a8abad9d0b9d0",
      },
    ],
    commitSha256: "sha256:4dac6f85a3b18322e506740e41a3a3fec241f072736be2f67e87b2fc05ff90cc",
    stateSha256: "sha256:a73c97a202c7a4d87325c5eb9351f1c6e357df8e9a950458cd4234604f0d8a50",
    snapshotSha256: "sha256:c4c35cd6a396258c600313bfd32ed3831c0d39880402cecc2ad049f8be2f9fc1",
  },
  "real-environment/complete-real-environment": {
    commandType: "lifecycle.complete-demand",
    commandDigest: "sha256:b4577bae294d97e620e95706adc2e8c40b4df16d6664ac06ceb1f5eb529d35d4",
    events: [
      {
        eventType: "lifecycle.demand-completed",
        sha256: "sha256:646cba6a32d54b496773fe33011276f4ee03511b9db698f34f74c3dc8e7b1d07",
        resultingStateDigest:
          "sha256:3d185497b24316b377bc8d2854db6e42efa95456472df52771e2998dcbab18ee",
      },
    ],
    commitSha256: "sha256:b61f3c7d76c1f1ded3a84838e2c717fab1bc36aa4349e2bb6ebc1a3d28f8a2b5",
    stateSha256: "sha256:4549240ba85472281945ef3464c4b4a932a4617ab08c8766f77b0ec77de8dee7",
    snapshotSha256: "sha256:0f9223fc2e6683bba9693de24d1f1695b1c13deff6441c9a2fc7b00827f95d16",
  },
  "real-environment/continue-with-historical-test-targets": {
    commandType: "lifecycle.continue-demand",
    commandDigest: "sha256:4b35d4fb2aae75f26af36a5048b74365dc46d4076552a8223238f7517a34428c",
    events: [
      {
        eventType: "lifecycle.demand-continued",
        sha256: "sha256:dc2c1b0564bd9c282382c2ef1f8a29401b58d0beaf7beb85d816cd05d309bd1b",
        resultingStateDigest:
          "sha256:0e17970cec75fc5bf7e1452b4f95c057036712b984d9c21b044a3f59cb1d6387",
      },
    ],
    commitSha256: "sha256:a14e7940d23ebd8e8cc5cb6f10e86550348c9ab30c9bcdd301ed2a795341ddba",
    stateSha256: "sha256:9dac385ddc3dcf689c3ca82217a5109b3fb41ff8adda01dde7a602b0ee121915",
    snapshotSha256: "sha256:7558e0d4b7baf7fcb3df36215f695050cf9c357664b8489e129d779c53ef02e4",
  },
  "real-environment/cancel": {
    commandType: "lifecycle.cancel-demand",
    commandDigest: "sha256:74e14c096f840ddaa45b763c5161537ce8d9aeb40cd82e5bf1bb028e1ddfc18b",
    events: [
      {
        eventType: "lifecycle.demand-cancelled",
        sha256: "sha256:c1769962e3d3ff7d58be002decb7e996e51a9c6182ff504d85f856170592e99f",
        resultingStateDigest:
          "sha256:60ce5f7a2ce7a255ea836b7d651e02c87711d0a637e4a3b64b6032a11eaeff1e",
      },
    ],
    commitSha256: "sha256:c29d16dadc6acb1716bd37bd96a61b63dc8c2a74e817b6a47fa0b797cf96a863",
    stateSha256: "sha256:8965ffb17e048636c65e2f20642fe420167c8c9cf6c996527ccbfd8bd1c3e456",
    snapshotSha256: "sha256:52edbd9444eee8a17782b9e7a3766fbe7694ca679c9b445ba09372f7496170cc",
  },
  "research/publish": {
    commandType: "publication.publish-demand",
    commandDigest: "sha256:f8fa82e7c95d654467b6e127922d356fd0a2b91a02e2d8f1d51a9d5fbc5e08fb",
    events: [
      {
        eventType: "publication.demand-published",
        sha256: "sha256:4e0ea3921ebbcf17658348ceb89c98fe5f29bc601d1380986a88863e30733fdf",
        resultingStateDigest:
          "sha256:15cd4366dc17d9bcddc4465f3ad02dca795efd410ec3d7b56849deed771a2188",
      },
    ],
    commitSha256: "sha256:608aeb0fa7ab771476c2f7d37c8029425eab0794c3af42a5c9dea40ee4501743",
    stateSha256: "sha256:18c362ebe767bf94d1445a7b5c1375cd054b5f2b101396d597dcb695050eb191",
    snapshotSha256: "sha256:dff495a1675d740a290fbe988fe307e66b07c9b148f37b9dd8681acd0f2a6d20",
  },
  "research/complete-not-applicable": {
    commandType: "lifecycle.complete-demand",
    commandDigest: "sha256:79472ee6cfa294d048e6aa356f1f1d872f5710e998ae6d8f2ea2491e2a6de4f2",
    events: [
      {
        eventType: "lifecycle.demand-completed",
        sha256: "sha256:3ea8e3230c6c56dd3b650e6d6fca10b4056e99ff29cc8fee233aa7ede518534e",
        resultingStateDigest:
          "sha256:fce0233c49bee3c8df092c82611399c31778da6063c4a8b03a5859e6ec2e6b57",
      },
    ],
    commitSha256: "sha256:01167554084ee9d3bcf4ef3050cce9f9d5a2a57e9cd94b3d6543fb9a69efe66c",
    stateSha256: "sha256:f07cee6c008a74c2a61e04a5ab59a6e7aef19fb2833c0835c96941bb28259bdc",
    snapshotSha256: "sha256:9ccf4d0b801bda80663a35e7435316e243509e37b49a72555eea95e6c095ca3d",
  },
  "research/continue-with-supplement": {
    commandType: "lifecycle.continue-demand",
    commandDigest: "sha256:0fb126e964b5f8256d0e2599f863347c0d0270d2496923c1fda13420c83456ad",
    events: [
      {
        eventType: "lifecycle.demand-continued",
        sha256: "sha256:678443f241cc9d613c0696eb21fe00cd5b5c2728c5fdb370a7b3303e57ff8c9c",
        resultingStateDigest:
          "sha256:f0e9d8b4a50b290a15fdeda8cf7bbb0223bde8964aa78c5f745f2968aca1336c",
      },
    ],
    commitSha256: "sha256:0503d7a00ff7d2ec9560ae67a9c5e63995fc18fa12e6cb4d153faade63f34e04",
    stateSha256: "sha256:795c3791e3b6b141710685bbd090088bc642678526bb07c4127b9cc84312ad4f",
    snapshotSha256: "sha256:ac32586901d608e149a7d7e30bc46964031546749c9f04d3695a29ae9d0ab06f",
  },
  "research/plan-after-continuation": {
    commandType: "tasking.plan-target-task",
    commandDigest: "sha256:608df8634baf47cf0e31d0b4bb1aafc7f0b8d78c3805096ae881c807447fcbaa",
    events: [
      {
        eventType: "tasking.target-task-planned",
        sha256: "sha256:182463d8b52600fe7cb7cd67d75e70c7cc2fb966c5f1211cd7a95cfed1a62612",
        resultingStateDigest:
          "sha256:af578da34ef844038138a229f5e78052ff314e3a33a31ede47bf87e43bbb1a33",
      },
    ],
    commitSha256: "sha256:234fcd836df9f8f44a1a5b413fa36dd777635b7a10ea06dec4f141d2519e6920",
    stateSha256: "sha256:695580c71eaf6e2b2624cada98bc8af74b8f60b16b9716bc1d6bc53e83a7b39e",
    snapshotSha256: "sha256:88d51b708daa272a90fb1550ac7296d34694468943be079025b1c379fcf41ea7",
  },
  "research/escalate-by-command": {
    commandType: "lifecycle.escalate-demand",
    commandDigest: "sha256:a0cbd49ccdb0208dfeee57d6aebb43f408af47a936abc0cf9adc7491626a46a0",
    events: [
      {
        eventType: "lifecycle.demand-escalated",
        sha256: "sha256:b6ad8535b2674ef57d1cfd84dc5a6161a40b37efb234ce96b0653588505df4c2",
        resultingStateDigest:
          "sha256:c14de16335cfb30b5ee62b253bd8fe1e105fc01ad8c0092d7e2a231bfef90574",
      },
    ],
    commitSha256: "sha256:62ab91168247c5e1d84072e2945ca8f2c53363f1779c5a46ae5e466cc44954dc",
    stateSha256: "sha256:3aebd05009f97ad57541865cb041752e09d024f219182643e5cdad2b8bd7abca",
    snapshotSha256: "sha256:28fee6bd356fefe4e2204c2f1de2ccc2433bf78c35c5ebc255c0ae8b7e31e6a0",
  },
  "research/cancel-while-awaiting-decision": {
    commandType: "lifecycle.cancel-demand",
    commandDigest: "sha256:b4145532b29a9b5362bbfc60b563ac8f4811dc1c3b988a800d7e851d018ee9a2",
    events: [
      {
        eventType: "lifecycle.demand-cancelled",
        sha256: "sha256:eda194343d817413879c482569a28b445acba112571925f1b4fc442794d2b95f",
        resultingStateDigest:
          "sha256:7de3712ef535202d6be2c99cdd970b6b7cc9d1ce1684949bbc98e46d5045ff62",
      },
    ],
    commitSha256: "sha256:0bc562d0b78ab29c2776c9b8f57bbf7a205c2732abb0e1537a4ed7648c562d5b",
    stateSha256: "sha256:72cac3a3eb8e1017afb9b7a53ba16d3502da01e3ecf9dfc7da1d85529d52b914",
    snapshotSha256: "sha256:4c118039eeb13bd7d0bd69452d266d1f1a59c494f6d1d29a4caa0a5aaa916724",
  },
  "judgment-facts/publish": {
    commandType: "publication.publish-demand",
    commandDigest: "sha256:0da94f1047d16448cc559846cf66f8341857f4e90019d07cc3ecb2e96895e95e",
    events: [
      {
        eventType: "publication.demand-published",
        sha256: "sha256:9898b4606c7391a5f887a0926efa8fdc3e2a47cd29405362b05a3716874ad91f",
        resultingStateDigest:
          "sha256:960a3f0ba39ce77a6505693409a67711e2212c77ad3d29c7378c3e6b05298dfb",
      },
    ],
    commitSha256: "sha256:6c2781c1eb2e95dcd0c46176656e79461311b71269405ce891a4b68b7dcaaf14",
    stateSha256: "sha256:5a7e85c83527d864f2706b8b9bd764f934fb9a64c2b30624bcdd478a0cc3ad29",
    snapshotSha256: "sha256:0e1f0acde54b865ac480a3738158b8852417ed59fda45117db2f6d99583a7668",
  },
  "judgment-facts/plan-implementation": {
    commandType: "tasking.plan-target-task",
    commandDigest: "sha256:23ff545225213a317a0d27a62c5072d0b986c8c0d8b150553995a9eac124fcd7",
    events: [
      {
        eventType: "tasking.target-task-planned",
        sha256: "sha256:e4d56eb402ec57a740aa55413a340eeae976fc194c0aab6dbfef0e138c094399",
        resultingStateDigest:
          "sha256:91c7c0a83a3fab1accb4d10f440de9d6c096ac7a74000ec1501134e07c9e01ca",
      },
    ],
    commitSha256: "sha256:326ad17226de34c05855fea50a503df985b6a903beedb20456953de38d6f64ad",
    stateSha256: "sha256:99e9e45bb0278af0bef0f0ee77ddfcf0bb33898e5aa468d90df260f8605c856a",
    snapshotSha256: "sha256:64a64ed48c75eecc244a0a0a7b510cc97dc7038f88ad91bc954ac39b922dc42c",
  },
  "judgment-facts/prepare-implementation": {
    commandType: "delivery.prepare-delivery",
    commandDigest: "sha256:de130cd8b8684043848a7bc32ba8696ae7ad88a07de5ca508ad9999b8fbc9e46",
    events: [
      {
        eventType: "delivery.delivery-prepared",
        sha256: "sha256:9ae1a5dd9d38d10039431377663362755e3476ca3bcf1b7393883e9b6372aaa2",
        resultingStateDigest:
          "sha256:0355c8093b3e468b6bccce6e77161d29fb129354e6a3fd99a9f841ad892b17db",
      },
    ],
    commitSha256: "sha256:06623237cc5127f1f54b4d895fbba0fb49e4295e52fc12f459bf5dd1ec223483",
    stateSha256: "sha256:2dcef2b6abed5c641b69c4768b57f24fe27ed6b0687106d54cfd366ecd949665",
    snapshotSha256: "sha256:dc7e7f72db72cdc19d7878f243b55846479aa746418edc289123e5f092c189f5",
  },
  "judgment-facts/outcome-accepted": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:1c05f2278a1354993ad7f67dc9255f5fc7525db957a77dc6131d0d5b38827b26",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:ec9f3dad09eb64c90b6568a470ddd70cf9833ab5d68627b59ba6350c0150d11f",
        resultingStateDigest:
          "sha256:22595c60b7a727d87ea1a9d57ea56d567da6fb1c5f3b16980ee6a05f7428059c",
      },
    ],
    commitSha256: "sha256:96d181ad7f2668eedec6040ee5a291a158a0371b2d1a6aefcd1b7db27fda02e0",
    stateSha256: "sha256:82915365a31d64b54dbc73d48e277a4cc768d89b3bb526e6ccc9c635cfc97c55",
    snapshotSha256: "sha256:728e77a6cce79c7e79a23e7e243981e9c4a54d225a3b4cf825afe010a8f690c0",
  },
  "judgment-facts/record-result": {
    commandType: "result.record-target-result",
    commandDigest: "sha256:6c6122dfda44674743fc8c432f5d2b833d1b6b4c928f8bf396aabdc06df6c186",
    events: [
      {
        eventType: "result.target-result-recorded",
        sha256: "sha256:93d0dbaba37ae05ac3e690a80ef4cef7988f5bd02c6950222051459e5b4336ed",
        resultingStateDigest:
          "sha256:247dccb8f4b11baf1bc5c054ed0343a62eae19c9b5b7ce179769e3fe70c9c47a",
      },
    ],
    commitSha256: "sha256:901bcb5dcbd6b0c61bf5dec0e88cfe10c61c0440dae805e5f02254fc199d1e22",
    stateSha256: "sha256:a52d43e5cdfd234b4f3dfb73863dc4b90c4938ad2dae6a28c01f286841994810",
    snapshotSha256: "sha256:78859e334cd183b693b90add8e6dd1a18c98ba36e679c3272b4f6c42f6f53148",
  },
  "judgment-facts/decide-with-check-anchors": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:86499de708548c3b101f4e8d75e3d2a53eb037613081a62ab5a6541c7d983d98",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:9deae973df08b554745462e45c578434f6a3fd4f4f974ce7d3e952d65a4f16de",
        resultingStateDigest:
          "sha256:1cf118faf3debd742ce3f1b5d8f4e766f1d2c7e8841cd40f660697a26051fb2e",
      },
    ],
    commitSha256: "sha256:35ccac0903bc99bfc8737dbcce8190bf604db1df64ab25d348f303cb449a1feb",
    stateSha256: "sha256:ea0e1b9107892584e2acd78f8381451930ae774e4142b57f276abe3266e316d9",
    snapshotSha256: "sha256:f8ebdc2c8ec7725f7d1bc0dec439641f758c9ce7ee7e6f9331ebc0e93b810a1e",
  },
  "judgment-facts/decide-blocked-waiting-on-user": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:4089d35a6f612c3d11d1153155c8928c3a8554cf0ef727e601adc5724c11e0ca",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:ced9b0f1f562f94d34edaf643c0f974cf0d58271b597eb251d0b41f7bd0f3b47",
        resultingStateDigest:
          "sha256:5c2cb218f8aaa9267c019fee1d1750247e7faca9dc979d5ac46ad322af8ba494",
      },
    ],
    commitSha256: "sha256:1c23a722d24fb1fb120ff3bac404ec43b10d1875693bbe2a1df686cd6c3d0c95",
    stateSha256: "sha256:5b676700dd350d9924387c397f0d17524fb007030539ad93b5c830638551fb73",
    snapshotSha256: "sha256:68d12a062e0111dfc5143c3f50067533df5753216a8f2a339c670f7cb6948fb4",
  },
  "judgment-facts/decide-accept-with-user-answer": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:6be22d267baa385f495749b868b5b7ab5e144efe412c2c14551951fef1dfa160",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:3014dab6eac9754b1f1e234ba616cef3b13746ec5c1e7d1d385ed4e741383dd2",
        resultingStateDigest:
          "sha256:2776bab86389fd068cf03c108f8e8dfe5b1cd597aa8c85eae39e06e9dd1a72a6",
      },
    ],
    commitSha256: "sha256:58e0a2460f321b4589958ca595b1cf4aa4c94a8bf6c0956f60963104ae04fba7",
    stateSha256: "sha256:861e502dc0100d82965bcacb7a0ac6bdd8e03e0453226134aa5c51de824a8c97",
    snapshotSha256: "sha256:7217d54226627ecd1aa8cb37b50992d4155f68e869b2ac5e85249cc110101aa6",
  },
  // 1.4.11 B4：第四段历程（合同替换之后再出产品缺陷），取自加入它的那一批代码；前三段一个字节都没动。
  "contract-replacement/publish": {
    commandType: "publication.publish-demand",
    commandDigest: "sha256:ed6e9c6f36a6f9cf6626f057966460d16a2de29e7253f2822a0f1fd83430752a",
    events: [
      {
        eventType: "publication.demand-published",
        sha256: "sha256:3b9c4b470b80e86528ee2e3af21bba526f9bf6e689730aa77d32217661aecaa9",
        resultingStateDigest:
          "sha256:6d6037307a2ef07c56fa18e14f2b1887fd66143fed419c913a8c24a51f32e535",
      },
    ],
    commitSha256: "sha256:3fd1f445f8631e6e22ae9a67127c123f11ae5b27b3cfd9152c58861d23b4c281",
    stateSha256: "sha256:0bafdc0a2b27a7ef11f2bfad279faf8454e9da5d52267ff4c0c773d2388d0d60",
    snapshotSha256: "sha256:14a1fd6989187b72898ff137b3b63a03a8d32c72e1dc6f82f756fec5b6d7f546",
  },
  "contract-replacement/plan-implementation": {
    commandType: "tasking.plan-target-task",
    commandDigest: "sha256:3a98f492dfea0bdd855edf77c84ce042c675e2071c81452336760c6eb98e3890",
    events: [
      {
        eventType: "tasking.target-task-planned",
        sha256: "sha256:7c9c4671a17ffae257d59e35b4a9323ea1bb8000657065bd3872ac483d1c5a96",
        resultingStateDigest:
          "sha256:455688319aa542b0d26c2801322e914abfc1e0a8a8c8b489b34b6c01a279faa4",
      },
    ],
    commitSha256: "sha256:d3b46cc0b0328442cef32b105707e2f63c287fdcc1f5659e7964e8d63e8d0381",
    stateSha256: "sha256:569608e7fc08e43564433ab1b1c6c25dec4523e7bf1e7a9f36b62960ce1ea655",
    snapshotSha256: "sha256:a50d3c0e2095e1ab75399f030cfa4788be03f473b59099c23fec0ffdde04d915",
  },
  "contract-replacement/prepare-implementation": {
    commandType: "delivery.prepare-delivery",
    commandDigest: "sha256:0900252f6dc83c9aae65139bb5bee85a7afdbfaecd426c5d0600aa62c562598a",
    events: [
      {
        eventType: "delivery.delivery-prepared",
        sha256: "sha256:310f9bdcd5813582439cc3a753998bfdf5d503243b4c4ed3872d18e563ae0136",
        resultingStateDigest:
          "sha256:2f949f937e735c62bf62954269beda99ab35ed185525afaad7bee03be9aac0dd",
      },
    ],
    commitSha256: "sha256:339895f52f5b06872746b80fb2e4d80059bb3dfdbf3211b1fd2dc2c0fb715149",
    stateSha256: "sha256:6afdaa93108c9986bcb5df6e33a602f30d52d3769232371637656b7b85b8fa7d",
    snapshotSha256: "sha256:d8ff258300fc96568f74ba6b053af2997b74ac63ace8539c9d9a5a370cb01e5f",
  },
  "contract-replacement/outcome-implementation": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:41d3abe18c125839d2b3ceea54c9c3700f1f41f5621d303aac0ee2026ff28061",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:f9a6c6f20ac679cf475e86406efc89bc8dab6afe485cc3e0f69dbca6fade91a7",
        resultingStateDigest:
          "sha256:130996dbba152546e00f56681c0e659fb82b920d06170bde284e725b3c659a6a",
      },
    ],
    commitSha256: "sha256:fee7719a0af2697c0223ba4967860a85ebf22b4645a0fe6b1fa18281f85bb0f5",
    stateSha256: "sha256:6effea99626fef91842182b1d19a4fbccb0c46761c3b7a388762b54917d1b213",
    snapshotSha256: "sha256:b734cd7e8bda43c0890103f040d0b6924d8a129a7a70f3363d5a202023ff40d0",
  },
  "contract-replacement/record-implementation-result": {
    commandType: "result.record-target-result",
    commandDigest: "sha256:80c2f08f9a5e9d3d1d19e239b916e1dd13178014a7f864a7d640e98e9ae8f259",
    events: [
      {
        eventType: "result.target-result-recorded",
        sha256: "sha256:d9343bfb38090d87c202d7713ef76b7b7ce9f738418bbb0405acefcfa1af0748",
        resultingStateDigest:
          "sha256:4de68bb3fc411ab55a0752566e0e8308953406c8724354e7118805c95ba87fd9",
      },
    ],
    commitSha256: "sha256:57053e5cb3f2da7cecf8f6b9e11e4e35f97f34f1251461d9c40d64ba41fc4de4",
    stateSha256: "sha256:373bd1e60d5fbe8376d37665de521a28ce3801121417c0b49e85b9150e786c0d",
    snapshotSha256: "sha256:56f4cadbb6425914b75b7a786185b916df016c9924f3deb3874f87ec0e95bd0b",
  },
  "contract-replacement/decide-accept-implementation": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:19278e59df191e536cb3465b91aa248d49075c60b21b8ba3bbbc89753f91deb3",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:31a8ff51f8f0d5ee0d34af51bc3b4b5d1e518240bef493a80fc9fcdece6e0b49",
        resultingStateDigest:
          "sha256:a974c4ae88858ad66b8db724174a963954693f226f343705b32aa498a21bd581",
      },
    ],
    commitSha256: "sha256:32ceac4d28d6943511a8a68e8dab8a53a8cde6a2587b81a2fb2a48247c1aeb88",
    stateSha256: "sha256:7d086eb545ff7dbce2fc7547c966b82fc250669d4f888285475dbe2cc51abba4",
    snapshotSha256: "sha256:41936780eb93e57354140e7f3b538e2afd7d1ba3ea7dcc6229634899ed71efc9",
  },
  "contract-replacement/plan-test": {
    commandType: "tasking.plan-target-task",
    commandDigest: "sha256:d67ce46f890e7478b687fc666699e59b8674b12960f64376b36e42c556755402",
    events: [
      {
        eventType: "tasking.target-task-planned",
        sha256: "sha256:b99e3f41b82c605203c6f836c6e6c447c46805cc49ac526fe43fb0a8ac4c88c5",
        resultingStateDigest:
          "sha256:f4c273724ed2c3515250562bda424c5a7dc56066f1f2ff51f263e0cd686b6356",
      },
    ],
    commitSha256: "sha256:07b6087b5c308069021e4cca643295ada1fb74307735bc667dde974bfa8fdbe3",
    stateSha256: "sha256:5b95a968b5e8745792339e308a688009ade0ecf0d641d14774b7e3f207f59486",
    snapshotSha256: "sha256:be633e52d46db08e8659f125c0d9c0a1a13b2ecabe61691ad18ac9e90c24d2d9",
  },
  "contract-replacement/prepare-test": {
    commandType: "delivery.prepare-delivery",
    commandDigest: "sha256:ba6bae60c9b77feed033ca52012cc051c1cab28666079809fd55c74d0cfed6a9",
    events: [
      {
        eventType: "delivery.delivery-prepared",
        sha256: "sha256:38fcb2bcdf1a1c7d77ccefca23563d6c74766c976bdd2387db748d6304fbdec3",
        resultingStateDigest:
          "sha256:861b3ee2b5f94b929cf52189e03a1bfcf4c3c50f82d7debab8cd8a7be87777c9",
      },
    ],
    commitSha256: "sha256:258324c33622c6285fa021dd0563288e62ddd19669d57021e64c03be478249c2",
    stateSha256: "sha256:74fd52cc65fbeba326ff2931989ca3ce088fbef44b4dbce6435166deca6438a8",
    snapshotSha256: "sha256:c89521bc51861b1cf34fb7cd0d90ae83a3bc150ca4442be605f52cd4656ad18f",
  },
  "contract-replacement/outcome-test": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:e58527ab5c403abcfbed9d6c28a859e730d30c34cacc3c0b91910b7fc68b6a21",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:b96c884e8df59202342b6c0dde35db05683083532c15152929f6ca44661e3803",
        resultingStateDigest:
          "sha256:c8626c5f7b63f457be73d7e833fccaaf733e042613e614089971dc2334edef89",
      },
    ],
    commitSha256: "sha256:1d8a512930a30f34b5c2d61f77b3185514b1e7a917c5728fbc257533616065ac",
    stateSha256: "sha256:a3730522fbadd98caa5efc7675c43fd3ba1d805a6888744a2a263bb4260e9579",
    snapshotSha256: "sha256:3ed41ffa77f43129c11b401161dcd3b8d32be7cdc4a1ae1d67a5c36d7faa13fe",
  },
  "contract-replacement/record-test-result-harness-defect": {
    commandType: "result.record-target-result",
    commandDigest: "sha256:eb6bed138cd80f75aa3bb4871527f7694b544ad141cf39d62e54976bdb42e2c2",
    events: [
      {
        eventType: "result.target-result-recorded",
        sha256: "sha256:d2950d17c2c756b459bc21ee785f2c380dcfdbdeaf366c100099d76fdfa55165",
        resultingStateDigest:
          "sha256:c64baa1229baf9b04b79a884c195d4914bcfa6ff12177e13bccda43153270c2d",
      },
    ],
    commitSha256: "sha256:c175b996543ea37be53030af914038dcbb5088f07e6d8e54d211554788fc00e9",
    stateSha256: "sha256:e0dace81b0997cea9170fcbfde6f65a24b0d42a2b285aff8ddc5d44824792cdf",
    snapshotSha256: "sha256:53627889eac82921afa40155ea12958e36d417e2276f006c31827a2a9a944d28",
  },
  "contract-replacement/decide-test-harness-defect": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:9ecdc3f315c7fb568db68ab96f2cd9d30aa8ef9561db7be994fe1ce795d2ec8c",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:edff35839f4a9c1a5f59a42616ebf6ed27da76f9ca4591d4d43f6a608ec45dfd",
        resultingStateDigest:
          "sha256:7e602879b6e59970e89e9228d4c6eecc63d0ae8345fa9db188523c4c12221253",
      },
      {
        eventType: "lifecycle.demand-escalated",
        sha256: "sha256:149637da7b25b756e555ce6df82188e204721a798c68a9cff2ce7a41cc1e6451",
        resultingStateDigest:
          "sha256:1cb63893e843bc716fe842af8dfdc06db3a6ef3c0904d08d3891632dfb4305c0",
      },
    ],
    commitSha256: "sha256:91470cdffd67246a0ec32eb6b26395a0ac8b53190c055a38486e37c06517954c",
    stateSha256: "sha256:5fa30277d230e7e40b30f0327e33d13a2e2ea6116b7286c8d67d078678ad20cc",
    snapshotSha256: "sha256:c4394910ac20cd026c94cc58327d86e96d704bd094f498f234a66861908a1622",
  },
  "contract-replacement/record-decision-replace-test-contract": {
    commandType: "lifecycle.record-decision",
    commandDigest: "sha256:79f40d9744a4487c988950d5d3d89eb5c0c01bee605a07eec169136dce112173",
    events: [
      {
        eventType: "lifecycle.decision-recorded",
        sha256: "sha256:4231b49e486cc06902c140ee17a484fb7a99a4e135ea322528727257662a1d25",
        resultingStateDigest:
          "sha256:a3b6e4a9c09f14518e9bd8fc14360175e5ecfdef50a9ffe6ffeb95591b9dfdd4",
      },
    ],
    commitSha256: "sha256:508a066267b8e4754f14de405b2f2b6a761804e7751fec29d3992227b684d889",
    stateSha256: "sha256:f7eeee779c5e7598d55720be65ee13d6e7ea92dc258c014624deb95aa634d8c4",
    snapshotSha256: "sha256:19326db93b3927fbe1c617df9a4690ef61f6f52612759f7f2ed31fd6890a176c",
  },
  "contract-replacement/plan-contract-replacement": {
    commandType: "tasking.plan-target-task",
    commandDigest: "sha256:a226c6eca66f247a29579c9b69b34eb38ccd9e88056cb5dc22dc90ebebc9281f",
    events: [
      {
        eventType: "tasking.target-task-planned",
        sha256: "sha256:7dae0b1fd62984fb2adaa54a4fa4e654e3ada8f713a485f5926a41ed0ceb4c7a",
        resultingStateDigest:
          "sha256:5101373568ebf481e0faa823b543693b1d4a88195fe1e74081d695b30e222139",
      },
    ],
    commitSha256: "sha256:387b43bb9d678079cadf6dd47197bdeae554dd247eaeac9088336b367e255174",
    stateSha256: "sha256:a9a3e3d33bd794589c318b905643469be43e6abf848ed131f451a4714661dd9e",
    snapshotSha256: "sha256:e8bffbc3cc1de897fceeafd0a8a7488e625590d09a80a23882b5725f054e3ae5",
  },
  "contract-replacement/prepare-contract-replacement": {
    commandType: "delivery.prepare-delivery",
    commandDigest: "sha256:d589e273f2845e9124524fdfd180e9e895040b020804b22de0feb33d5e532b6a",
    events: [
      {
        eventType: "delivery.delivery-prepared",
        sha256: "sha256:9f79f30e93a2fcce1674bae2eb9435d520b550cca58f8daf982ca74c526f7e8f",
        resultingStateDigest:
          "sha256:fc8b18fbb238325a339e098f223e3f107b015ab393a69c26fe2c3e80338eb130",
      },
    ],
    commitSha256: "sha256:b0e1e2a7b08ada2418d8c3cf1b1dd02c2fccda0631187b3d99c2f0575479e772",
    stateSha256: "sha256:c023f6cd8f57d52dfa5f691344d26ff42b3722529f9cb75d9826c79b95230d27",
    snapshotSha256: "sha256:7b041a9a2f10b93d2600b1084e151916354dc2f531a464cd22ba88beff66b891",
  },
  "contract-replacement/outcome-contract-replacement": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:bf75b582321da8eb5826e98d9f9073cb8959763c6c58aa496ba1c570d76f3060",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:ea1fcbedf7603fc0ceb6a5d228c8aff3425f0d6825054994e3ff8195680bc45d",
        resultingStateDigest:
          "sha256:ab540a86b88717b03acb87817bc7a65684341897d8b6b842c540772d2e98edd6",
      },
    ],
    commitSha256: "sha256:1cfb9a84f4ec5a4c7906a0474b8d43f7689ab7275ac47ed267e5ee1c4a23c22c",
    stateSha256: "sha256:0637281da096e2b121297421d781a2548390a7fd686b3bc926b426a3d34cf463",
    snapshotSha256: "sha256:9d9fb7d1701ca2feb394dd8486893083e462d893f7ca083e4c1f4a6b0a0ad7aa",
  },
  "contract-replacement/record-replacement-result-product-defect": {
    commandType: "result.record-target-result",
    commandDigest: "sha256:f7282097e61688ecf3ab068ec862d559dcfe3ad49f22c253ff33d67c92c8a5f8",
    events: [
      {
        eventType: "result.target-result-recorded",
        sha256: "sha256:bc504052c0a4713765ebe17b0bc882195fb3b40ef8e7bdaa997cc646e341fcf0",
        resultingStateDigest:
          "sha256:f323d1aca68da09aad232678451a5281599eaf12f2f78ef3782926291bf28784",
      },
    ],
    commitSha256: "sha256:6b166bac46f75a6ecdc0040b06f825f4365056b3dc19d449c5edb1756f8c7fcc",
    stateSha256: "sha256:59845e62e0adddd4e4344c055f4ad2fdc5de7e03e5c8a5eb4bd23f99c61d5856",
    snapshotSha256: "sha256:cc5118e6084470e360df11caadd36c851bd18986e332d32bc9acff90d379ddb4",
  },
  "contract-replacement/decide-test-product-defect-with-authorization": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:cd730f86e6037bd967dfd1242c632a93b792707d12103f5d92c61c4cbd850907",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:6121312a0ccf3e1ce0404e71335a31ad09f2834c3e1bce6bcfeb46b081149d58",
        resultingStateDigest:
          "sha256:67bdcb7acd30819c7558438065a13d042f5db5af7f14c3b9621df2c3a1ff513c",
      },
      {
        eventType: "review.product-defect-remediation-authorized",
        sha256: "sha256:dacb2054d3c87beacb8d82fcf12c979b2bf0c55c3e08b48729836457c0f81fea",
        resultingStateDigest:
          "sha256:b53cb850f04c14e00218faf68059101ab3d2e797e37ed349f322a4d359e51cd9",
      },
    ],
    commitSha256: "sha256:cfe06c312703a14baf98c9ab8d9f362cc913f687bb196736f5ea25dd45826f35",
    stateSha256: "sha256:09f7cd2d66f0ca1dea197952a44c9239cc5472ba99ccd6d3fd9b7c86e59d4534",
    snapshotSha256: "sha256:dcee9c039fb5536f289c68cf908ec06d8f97c13a0e5d9c9bd3bd36a331ae84bc",
  },
  "contract-replacement/prepare-product-defect-remediation": {
    commandType: "delivery.prepare-delivery",
    commandDigest: "sha256:58a12deeb5b0c8ae2a998fd1797f8d83452e33e9bd04ec94572775bcfeda1296",
    events: [
      {
        eventType: "delivery.delivery-prepared",
        sha256: "sha256:24368dcaaf53a235e3d283b302cb003e1cd657456c8afe247eb5475be7acea1f",
        resultingStateDigest:
          "sha256:90a844823da16012ab0f8b011345e43712c71200decdc31128627363f1a859fb",
      },
    ],
    commitSha256: "sha256:6f5fea2359f41cdbe78fc07b79c7b4180ec84c77c029b347468507a717399039",
    stateSha256: "sha256:6df38a87649ea89fae7161d3fd3838b5b2f3216375055cd8e56b1a89097046e1",
    snapshotSha256: "sha256:6e5ad089eeebc8b80dca2c3d260fd99ff6fb8521131a396a01e7bf7f877e1375",
  },
  "contract-replacement/outcome-remediation": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:e13534049e3670fd043794ac8b22a106e16c90706d91d4307bb0e156611a6cc9",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:019faf5591aad617c645c6e389a5f498496ba57561db8e60535be331f9910428",
        resultingStateDigest:
          "sha256:18410910688e0b6fc3c115e86db123aad92ae56f2b5623874b1b79aa1c261243",
      },
    ],
    commitSha256: "sha256:0b8ef803d5162f51542b7af35f2db87d51bd77bbad1769ef00436eeb749c0268",
    stateSha256: "sha256:bdd1c6e2367e8008c2b154284bd94122d3aac182deb0a21f43b49548f339d1e8",
    snapshotSha256: "sha256:57c01ffb9fee3455ac520b2c9d14e97271c2d00be56c038eeaace3abde732b90",
  },
  "contract-replacement/record-remediation-result": {
    commandType: "result.record-target-result",
    commandDigest: "sha256:da873a96bb7be522d2fa9d1341779f3aa7183869bc32682ced7feb6cd03abc8c",
    events: [
      {
        eventType: "result.target-result-recorded",
        sha256: "sha256:d070f32dd6b812c1fe605877d1958c08df8304fe04b48429c4a78577ce1417bd",
        resultingStateDigest:
          "sha256:db573f74f0a9f91a671795c9500ed64487338b0ddf0df908483b3b1b8003c7a8",
      },
    ],
    commitSha256: "sha256:a018bdb64a725592a967f0ce88bc4e93a2bb0a38888e98bbb94461738c43b1a6",
    stateSha256: "sha256:0ae12edf594fa7ae9ef6f3fdbff76517ef458ff495ccc5872cb4df9c127cd9e4",
    snapshotSha256: "sha256:4480bed119398d347d115cfc6dd4c7de2a07d290fcdc74ee391d54467ed6dff4",
  },
  "contract-replacement/decide-accept-remediation": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:97a7c9a207903ade300f0a40880f5a52053b4a8d8360f6f07078e01f603449d6",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:a7dbd5b8449969d11402802041e435550acbef45982189d33c64f101a5bce284",
        resultingStateDigest:
          "sha256:5fb67c669281cccb3029db5eb103521f8755ca3a914009b72b78d0a0e1dd0b73",
      },
    ],
    commitSha256: "sha256:de6ba32fc5bda83f78b2b16a52d12f91bb75a046d95865c174ba5ebc093dfe0f",
    stateSha256: "sha256:53207854fe1cb239a5657b6e42e69d31b6ed6c824ebb645db8e1ce98bc3bb5cd",
    snapshotSha256: "sha256:d3b602b32d45de715de13065128aee8837418b1bb64c3ccb0ca6926d1ab23b34",
  },
  "contract-replacement/plan-retest-after-replacement": {
    commandType: "tasking.plan-target-task",
    commandDigest: "sha256:78a1594220358a0833d80f355348a5d3c71d36476b8acdc7c43773776f9680aa",
    events: [
      {
        eventType: "tasking.target-task-planned",
        sha256: "sha256:59f16dd667302dcdd2ee47898ea3a70466b75370a4e908e94f2da3647996bf89",
        resultingStateDigest:
          "sha256:5a05ad6313ebe70ab04bbe93e225f00faca0a39789b7a439a9324c77652b4c7f",
      },
    ],
    commitSha256: "sha256:f3a82e7e4e2dbea884b209db00c04d7cd419b1199d25c23909d54e909250a75d",
    stateSha256: "sha256:2d0118d705da632a9295ed679c952d076cbefb29c9cf63e3c454b0fe48a7d89c",
    snapshotSha256: "sha256:3aa22e46b6f2762dd03ff17e98d1291945606b6efe18a71aa539e6b9408405c7",
  },
  "contract-replacement/prepare-retest": {
    commandType: "delivery.prepare-delivery",
    commandDigest: "sha256:9e1556bbe489669ae4c1db4b88fea3634df0314d3d6ed434fd80ef7e22d59a49",
    events: [
      {
        eventType: "delivery.delivery-prepared",
        sha256: "sha256:9e0a2a9db50df77c84094787eeaaef2a68210dedca7792b87425311ce34ff2c1",
        resultingStateDigest:
          "sha256:0c4d8c71a242440493f1fe879d5ed23a6ce3c93dc58eef115995bb62b246bc50",
      },
    ],
    commitSha256: "sha256:dd55bd04490dd15191fa7a592ecfd061a9e5f4c7aa89a48bc09b9bd1cf511dde",
    stateSha256: "sha256:60e4b225bf98944872f7747c2ca86322201fd2d262cf38a857a212cf0369a1e8",
    snapshotSha256: "sha256:dd7e8d7329554924bc2eeaba311b7b657491d7a318cd783b6cf1b954b85f1472",
  },
  "contract-replacement/outcome-retest": {
    commandType: "delivery.record-delivery-outcome",
    commandDigest: "sha256:d452ae13396684ad2dc4841d7bbbdf694f9e7e12587eb49fec15466763f23853",
    events: [
      {
        eventType: "delivery.delivery-outcome-recorded",
        sha256: "sha256:1b255246c206d95d79677e32bc9f985e981e71cd8efa1c42823cbe304c68f0c0",
        resultingStateDigest:
          "sha256:f394e01290feb7bcc230a4891dd79306255a638fb262d58b843c32af6c0efab5",
      },
    ],
    commitSha256: "sha256:e13de1d7985a53fb5115f0f6d56ba9e3b0fea91f69175a5a6d4aa1c07ab25d53",
    stateSha256: "sha256:d20ac74f657551888fe8d728b48ccab945b95b92b2db069a0d8daae065e5109c",
    snapshotSha256: "sha256:11bdc3b89964093d6778836481a10c0d4095674f1f21e31ea010f9e818753646",
  },
  "contract-replacement/record-retest-result-pass": {
    commandType: "result.record-target-result",
    commandDigest: "sha256:c1efd78afae81665df7c1cda8ba0b56075a824d6164c4481be34138784c40181",
    events: [
      {
        eventType: "result.target-result-recorded",
        sha256: "sha256:43269e361fe6a3aaa7ae9a4d2354abc763af114a90af66e09b6c88334a7170e1",
        resultingStateDigest:
          "sha256:a9b1fd61c923e1188877b23666b140ba7fb0079ef118674a42a0dcf2a12a1915",
      },
    ],
    commitSha256: "sha256:f88bb3e4eda70b419ea7068ca561944569ca19259b0d6c8427f571a56f886c7f",
    stateSha256: "sha256:6aea34bc95a445b4f2c9f69c849f248b7b03ccff32d71b8732006aa5af0876fc",
    snapshotSha256: "sha256:202a1aba26726d9806f66a2c8d0d7bfe5d719c5f1251a3bbdb29ce83574f5d16",
  },
  "contract-replacement/decide-test-accept": {
    commandType: "review.decide-target-result",
    commandDigest: "sha256:b1048201313aa08f2a38eb2981390cf7d81f4f8c2c35be1e8fad1cb073e42e7a",
    events: [
      {
        eventType: "review.target-result-decided",
        sha256: "sha256:75faf06f76f3a16ef2f0b3dd0057bb44cb7fd0d5f4248192934af0b4477afa55",
        resultingStateDigest:
          "sha256:ef33e97e4242e221a3572217167e715312dc6e2566ab0aeb856cdef7513b3abd",
      },
    ],
    commitSha256: "sha256:f5c98c2082d46d7d0ee554c18ceaaec93a3e8d7f82782d6f7f5d6a9895ef5b9d",
    stateSha256: "sha256:102b2c650e18379da7ae8cf58105416fc88f3135641750fedd79c3ea4ccc03d3",
    snapshotSha256: "sha256:483c66bcaf81c1f598aa9f749b2a37b6d5898e58276bb239c394c79b9b954d0d",
  },
  "contract-replacement/complete-after-contract-replacement": {
    commandType: "lifecycle.complete-demand",
    commandDigest: "sha256:fddd53f123c22e356c7b4e9b02bc4d83f2256b19a910fe88dfef4b6178c89b76",
    events: [
      {
        eventType: "lifecycle.demand-completed",
        sha256: "sha256:477c38fe783cf8003cb3da973e4230ebf2eadc9c2713f7cfdbf2a1316eafe0c1",
        resultingStateDigest:
          "sha256:013cb86686cd6a76ec4dd7b73233ddc86452875308d3b6e838dc3ae06d8468b5",
      },
    ],
    commitSha256: "sha256:963466ac76815995e7351328aebae35fa6db5720fec9469348f8f8dd2025e125",
    stateSha256: "sha256:eada6738afd5d3d88c700d6341297e890a8033f65455e8e33d6d23675d06727e",
    snapshotSha256: "sha256:4325da0d57bda020bae1f492caa30980d07eda07a7a52eaafbb10bbaf6997884",
  },
};

/**
 * 发布日志、受管证据发布事务与两份证据计划：`pinPublicationTransactionDraft`、`pinManagedEvidenceCapturePlanInput`
 * 与 `pinManagedEvidencePublicationIds` 在同一份代码上得到的值。
 */
export const DEMAND_EVENT_SOURCING_JOURNAL_PINS = {
  publicationTransactionSha256:
    "sha256:6294fb1d3101816216d4a5a23204ee0bae8ba856ac8713b73ae7d7f4abf76c03",
  publicationInitialCommandDigest:
    "sha256:a63e2ac9f9821367d6a18a5fb072da57b90ce2639a2d7376dc63d5740d6f85da",
  publicationInitialCommitDigest:
    "sha256:cca1b15494edb48fc495cb0fbbbd8a406f7022a9bbc1cbfad3be9b81046763f5",
  capturePlanDigest: "sha256:aaf4707454230093229e496ef003aa72de3032ded25bc04fc3cd8d04dfdfade6",
  capturePlanSha256: "sha256:2efd00ec3cc4abe601f61a4d3e41911fd08b58b72420a1ff8a091c378fe264d3",
  recordTreePlanDigest: "sha256:07af43e64a1ad8942c4040ad9db1e51f4641e9d5803bd27990868851237dec2f",
  recordTreePlanSha256: "sha256:673ce3568c20535bf01b47b8c70f496b0a56d156b4c461d9790128f89d035d23",
  evidenceTransactionSha256:
    "sha256:dc678490a6cb8463cf801ffc5eba431a78b0bf326e9627c92aba0fff26ba807f",
  evidenceTransactionDigest:
    "sha256:489ed9a4a55ebdb086f144ca55c18375f5d593cba6f5c78c21c8100d598ef4f2",
  evidenceCommandDigest: "sha256:b8c51dd7de8413b5b4198058620b03956735d4be1649cd807ad29fe01b537e60",
};

/**
 * 以前的版本写下的历史（同目录 `golden-replay/` 的语料）解码之后的样子：每条提交一项，是它的各事件经
 * `decodeDemandEventSourcingPersistedEvent` 得到的当前事件按内存键序渲染、依次相接后的 SHA-256。状态摘要由
 * golden 回放测试钉住；这里钉住的是解码出的事件本身的内容与键序（投影与工具结果读的是它）。
 */
export const DEMAND_EVENT_SOURCING_GOLDEN_DECODED_EVENT_PINS: Readonly<
  Record<string, readonly string[]>
> = {
  "2026-09-24-escalated-cancelled": [
    "sha256:a9732f40071e9dbc9b033fed3d5dd328fd682a3595f98caf40224a3e33a18df4",
    "sha256:3f583ef777afd4596b994d03dc4fa6e4d77504da5a6ffd24928bd3d5a1994ed1",
    "sha256:54a67031f0daa44c5124a473329a593b125d3143abcaec7a15effc4bf175d3ea",
    "sha256:5451409e452dd30abf01b7ad4b665c5d8bb3e02e170639c58f2d25992c969c18",
    "sha256:72ad159283fc63a5d466e6d9833637ff16eaf09b3d724e36e0b868b95cb61b5b",
    "sha256:6fd94f1dd1b28f5f40b164fb1cc81faf04a0b7fa8b78184cf3784997d57a07ec",
    "sha256:4138b93d7c4c37e3966b6ba2d5a9ae38a855c2a7effacff16caaa98ddb7e0f60",
    "sha256:b5b42d5ab92746b7d66a2ec3906d323db114b0bb83fd67ff83b3a424ab6b8678",
    "sha256:402d82633b472cb53fb5813fb21f9c55c8a879ebaccf8e0ba6d7e72151a7ccc6",
  ],
  "2026-09-24-rework-accepted": [
    "sha256:47b3ffe7b835d801b240a83c85cd2b6d1aac504ded739beaaa1d261d6ab67d23",
    "sha256:68e540aa7b76b979c3982c1b8273ce685f69a74448d272f222e49fccd039b0c1",
    "sha256:d8a50cf13139f1081908f9497dae63aef4b7f042c55a70af4a99c02a6c899aac",
    "sha256:70626bb9a045f3d904be0d2d288321b8b3eb74eaff8a10b3fc2e872b1050bed1",
    "sha256:a03d5146aaaba81c22adfd233fc127da5688cf6c04b67a5a8c8b3f8eda55e224",
    "sha256:d293e9738029860da21e91202074b6d2aee71854e90fe24bc616856cfb1a30d5",
    "sha256:84d0adfbee123303884352710f107fee4c7439779f1860fdd2e76b7b1bd646c4",
    "sha256:03fab418f3369f95a4272623ad9f188eea14ffd9f91684e66301165d315ba830",
    "sha256:6559aa7c9ed4fa66f5e2d1132745bb5998c639986ed60c26b8d28bd8c8e25d1d",
    "sha256:a0761138c527a1c550ac907af164c3cfffcdc7832e625e464a453a5582402381",
    "sha256:2f086d4cf8865b4c8e0dae5261265806c99ad1511ddf14a7b10e7e9c796d34ef",
    "sha256:70f708dc25938643c02019e7f73368b2ddab3761a943fa6de50244a84d246cc5",
    "sha256:768434d9b76bd66fa45edd96b80c79adde2cc95965aec43855b04ce452365422",
    "sha256:8e13f408cecdbee36ce11a70d1a995cbc58b5aa855ed25e71156be572765c54e",
  ],
  "2026-09-25-implementation-and-test": [
    "sha256:17091e75d27b741f3bb35a5a89de2b6fb6764b561647cdf9e4146099fb94acd6",
    "sha256:86a8d2d7c62375359dbdcae22342ec8d1ce827cbe3754b2d04cd7114406add7e",
    "sha256:2efbfe7f0c3c8094883224cf30d8efc336243f4a2e946b0cd58ff6a2a100c1f0",
    "sha256:1ef5b2ee730bc0e19364789a7e6de188b596efe16c5961a3f6f36925ce911bc0",
    "sha256:62eeb8929938de0931a099c7c28b13c25738c8bd1c21e48e7af4c525543a5d17",
    "sha256:629f09203691de39a56ad89ce73a834905d0adc8eb03f6b7189c4d45a8aa2eb3",
    "sha256:859c79fc475a42576ad8a03849d852e31402a7e257dc093d7354ff1ebba6e254",
    "sha256:4b91e36db88b7d7590415c1320e7527eab4c43e81fc8932e85dbe38dc1f36cff",
    "sha256:c644264984dd03d7c1265b98fee20ada1b881bcf3da3e41287cd980c66f0f672",
    "sha256:78f1bb62bd70dad5abea8a0ea669b01927c4937ea9fa7ddd06caee77b54fe257",
    "sha256:5245a87b79701eba25e6bc7a49099f7396299eeb937b7081dbee6e9e1fa8e1f0",
    "sha256:d38aafb619b31418cbf931b4238b183e2d156f23c6be034dea52ca423e03d1b1",
    "sha256:084f48a4621db838e2082170fd2bf6c7221bbdff25d672dcaa01cb60eb616b46",
    "sha256:ea9b49d09edb5521076968956b661888fcbe52fe6c773f186d473b247c159628",
    "sha256:8df2fa1f89d2d22bff516f7cc52bb0b9a4e0950db3e3a7c5bb05666206a40d12",
    "sha256:3744907168ad2fdfd0f7c37f34828067f94d4690023053487cc7a720fd0802e9",
    "sha256:4565397046a9fa733b39acf6ae21ef56bc5b7f40ac38cfe931cc9d79b23c5e55",
    "sha256:dc4e1f33bda231a25310179f897e5dcc0f1ab82ab03559e58b2260eec1d0419a",
    "sha256:32582535e0c66f61693dd990bff833dcad9cb12d06ceeddd6eff77e5a2443770",
    "sha256:70960b62d7438cbacc5523da5d799460989a4fa3fdc463d9e8f3f478e0762ef1",
    "sha256:2aed0121717342dbb70d2e35ca21486afee7823c4efef0af2dbec6a14aa32887",
    "sha256:962afbb3561d8c6058ef185a1b51072e4a545dff6507e3881dad3b370a4bee64",
    "sha256:7e3ac57e516751e72de643ecee4ef3798c6d2257b7e2fde0ec3e609b4be3d9ea",
    "sha256:43dae1c96b0676d6cc0520505fd6de2acfc7e0e48af7da734af2e1747bf7f031",
  ],
  "2026-10-19-callback-reissued": [
    "sha256:ceb8b9dae96e7092c64f9314f37ba971d744fbbe8c3a684c040547cb17263d78",
    "sha256:d1ea27c31138afe2cd8f70047ef04cd935a1cc902af10363c503f723d6501a91",
    "sha256:b9c978529e42319ac1e222d1c7c0ae4649c94be9ecef55f8d9e5b7baf8d26761",
    "sha256:369b387140b7e7a45e09e3ccca5a155246947183205d18f4c7bf8c2c30b5cbd3",
    "sha256:ab13a1d02525fbc2d74ba155311a89175d5b93ef37fee3567d16a95c710a2121",
    "sha256:28dd7e3440236d5bbc70968f12f64ef14d3e5fdbba89db2b582329e446037d59",
    "sha256:ae57b36ab6c9236ebec37609d3b05ee164558911687f9ef53c3df47c2abfd984",
    "sha256:4acf481c9cadced88c2285fe728cf5c2032afcc3bd78f07062571dbc8688f368",
    "sha256:191f9b9ee139cddbad775ba945be7aaf68d27ff02ccebc338ee382ad99eb7fb6",
    "sha256:797128ef37b76568da30a5ef04c44002c51b97d8d7cc554457cca589dae836bf",
    "sha256:b4b075dfb623a42969cf6bcfd3c329dbd9ee889760aa28e47740b615c67f083b",
  ],
  "2026-11-02-tmux-1.2.0": [
    "sha256:8d8ad13c46489bfab254761f69a2aa675e5d4cb8c7d65ed3b0edbde54a0feb3d",
    "sha256:2475bc24de074a33c3ad9cf4e2183c1085a9afde94177d076e302c60134a6df9",
    "sha256:7473ff9b2c8cf54aebbfcee7603c9a02691c422bcf75b7f5040278bcab3fa655",
    "sha256:385bc27ff363ace870cf98256738a8ca9f5fca6bbf7ebc5158fcdb1b3b779dc6",
    "sha256:e7df07db8b09a694622574c7d23151831584f2db706d27ffe119e574a2f8e0e2",
    "sha256:93965de44abb6ddf4484eeb0dec14bf528b21d29911c32902ad0f5fdb10befc4",
    "sha256:e0f74085ef3fbdd929a4ef4add168a753480192f18885d4f90d243465656d748",
    "sha256:7dd95deabe815dce4d24c8f8062af04fa587818743309c1a83f8c9e0b1e4bffc",
    "sha256:c7cc898eba00a8c7e1e9ff7fcf08aceca1a9920bf5a226936d345c071de5d290",
    "sha256:a84a20f1baeac3e44380c6bc2c34e0611f1c611b9826324113d71f5048ea2e53",
    "sha256:ad9ddd6bf7b52d503394da5a47c88e4c6785f5bfab0920d88d05d803542e602d",
  ],
};

/**
 * 读回的事件违反关系时解码的结果：`accepted`，或拒绝它的错误的 `code:reason`。
 *
 * `header`：每种事件取历程里第一条持久化封装，把封装头的一个成员换成别的合法值（另一个 Demand、另一个事件
 * 身份、另一个时刻）。事件数据里带着自己的 Demand、时刻或由记录派生的事件身份的，对不上就是 `relation`；数据
 * 里没有那一项的事件不在解码时比（归属由归约器比）。`data`：改事件数据里的一个成员。这张表钉住的是解码器
 * 今天查的每一条关系与文本规则：批 7 重写解码之后一条不能少，也不多出一条。
 */
export const DEMAND_EVENT_SOURCING_DECODE_OUTCOME_PINS: Readonly<{
  readonly header: Readonly<
    Record<
      string,
      Readonly<{
        readonly demandId: string;
        readonly eventId: string;
        readonly recordedAt: string;
      }>
    >
  >;
  readonly data: Readonly<Record<string, string>>;
}> = {
  header: {
    "delivery.delivery-outcome-recorded": {
      demandId: "accepted",
      eventId: "accepted",
      recordedAt: "wakeflow-demand-event-sourcing-event:relation",
    },
    "delivery.delivery-prepared": {
      demandId: "wakeflow-demand-event-sourcing-event:relation",
      eventId: "accepted",
      recordedAt: "wakeflow-demand-event-sourcing-event:relation",
    },
    "delivery.delivery-rearmed": {
      demandId: "accepted",
      eventId: "accepted",
      recordedAt: "wakeflow-demand-event-sourcing-event:relation",
    },
    "evidence.managed-evidence-recorded": {
      demandId: "wakeflow-demand-event-sourcing-event:relation",
      eventId: "accepted",
      recordedAt: "wakeflow-demand-event-sourcing-event:relation",
    },
    "lifecycle.decision-recorded": {
      demandId: "accepted",
      eventId: "accepted",
      recordedAt: "accepted",
    },
    "lifecycle.demand-cancelled": {
      demandId: "accepted",
      eventId: "accepted",
      recordedAt: "accepted",
    },
    "lifecycle.demand-completed": {
      demandId: "wakeflow-demand-event-sourcing-event:relation",
      eventId: "accepted",
      recordedAt: "wakeflow-demand-event-sourcing-event:relation",
    },
    "lifecycle.demand-continued": {
      demandId: "accepted",
      eventId: "accepted",
      recordedAt: "accepted",
    },
    "lifecycle.demand-escalated": {
      demandId: "accepted",
      eventId: "accepted",
      recordedAt: "accepted",
    },
    "publication.demand-published": {
      demandId: "accepted",
      eventId: "accepted",
      recordedAt: "accepted",
    },
    "result.callback-reissued": {
      demandId: "accepted",
      eventId: "accepted",
      recordedAt: "wakeflow-demand-event-sourcing-event:relation",
    },
    "result.target-result-recorded": {
      demandId: "wakeflow-demand-event-sourcing-event:relation",
      eventId: "wakeflow-demand-event-sourcing-event:relation",
      recordedAt: "wakeflow-demand-event-sourcing-event:relation",
    },
    "review.product-defect-remediation-authorized": {
      demandId: "wakeflow-demand-event-sourcing-event:relation",
      eventId: "wakeflow-demand-event-sourcing-event:relation",
      recordedAt: "wakeflow-demand-event-sourcing-event:relation",
    },
    "review.target-result-decided": {
      demandId: "wakeflow-demand-event-sourcing-event:relation",
      eventId: "wakeflow-demand-event-sourcing-event:relation",
      recordedAt: "wakeflow-demand-event-sourcing-event:relation",
    },
    "tasking.target-task-planned": {
      demandId: "wakeflow-demand-event-sourcing-event:relation",
      eventId: "accepted",
      recordedAt: "wakeflow-demand-event-sourcing-event:relation",
    },
  },
  data: {
    "cancelled reason not NFC": "wakeflow-demand-event-sourcing-event:text",
    "cancelled reason with a control character": "wakeflow-demand-event-sourcing-event:text",
    "result callback id not derived from the result":
      "wakeflow-demand-event-sourcing-event:relation",
    "result callback prompt digest": "wakeflow-target-result-callback:relation",
    "result duplicate evidence resolution": "wakeflow-target-result-callback:relation",
    "result session prompts end elsewhere": "wakeflow-demand-event-sourcing-event:relation",
    "reissue callback id not derived from the result":
      "wakeflow-demand-event-sourcing-event:relation",
    "reissue generation does not follow": "wakeflow-target-result-callback:relation",
    "reissue binding id outside the brand": "wakeflow-window-host-binding-id:format",
    "published reference names": "wakeflow-event-sourcing-version-evolution:codec",
    "unknown member": "wakeflow-event-sourcing-version-evolution:codec",
  },
};
